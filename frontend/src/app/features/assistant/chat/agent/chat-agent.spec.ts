import { ChatMessage } from '../models/chat-message';
import { ChatTool, ChatToolRegistry, defineTool } from '../tools/chat-tool';
import { ChatAgent, maxToolSteps } from './chat-agent';
import { BackendReply, ChatBackendClient, WireMessage } from './chat-wire';

const conversation: ChatMessage[] = [{ id: 'u1', role: 'user', text: 'how much on gas?', sentAt: '2026-03-15T08:00:00.000Z' }];
const fixedNow = () => new Date(2026, 2, 15, 9, 30);

const ask = (name: string, args: unknown = {}, id = 'c1'): BackendReply => ({
  type: 'tool_call',
  calls: [{ id, name, arguments: args }],
  modelSteps: [{ type: 'function_call', id, name, arguments: args }],
});

/** A backend that answers from a script and records what it was sent. */
function scripted(...replies: BackendReply[]) {
  const sent: { messages: WireMessage[]; tools: unknown[]; today: string }[] = [];
  const client: ChatBackendClient = {
    send: async (request) => {
      sent.push({ ...request, messages: [...request.messages] });
      const reply = replies.shift();
      if (!reply) throw new Error('script ran out');
      return reply;
    },
  };
  return { client, sent };
}

const total = defineTool(
  {
    name: 'get_total',
    description: 'A fake total.',
    parameters: { type: 'object', properties: { category: { type: 'string', description: 'c' } } },
  },
  async (args) => ({ category: (args['category'] as string) ?? '', amount: '42.00' }),
);

function agentWith(client: ChatBackendClient, ...tools: ChatTool[]) {
  return new ChatAgent(client, new ChatToolRegistry(tools), fixedNow);
}

describe('ChatAgent', () => {
  it('returns a plain answer and sends the tool list and the person\'s date', async () => {
    const { client, sent } = scripted({ type: 'message', text: 'Hello!' });

    const reply = await agentWith(client, total).reply(conversation);

    expect(reply).toMatchObject({ role: 'assistant', text: 'Hello!' });
    expect(reply.attachment).toBeUndefined();
    expect(reply.sources).toBeUndefined();
    expect(sent[0].today).toBe('2026-03-15');
    expect(sent[0].tools).toHaveLength(1);
    expect(sent[0].messages).toEqual([{ role: 'user', text: 'how much on gas?' }]);
  });

  it('runs the requested tool, sends its result back, and returns the final message', async () => {
    const { client, sent } = scripted(ask('get_total', { category: 'Gas' }), { type: 'message', text: 'You spent 42.00.' });

    const reply = await agentWith(client, total).reply(conversation);

    expect(reply.text).toBe('You spent 42.00.');
    expect(sent).toHaveLength(2);
    expect(sent[1].messages.slice(1)).toEqual([
      { role: 'assistant', modelSteps: [{ type: 'function_call', id: 'c1', name: 'get_total', arguments: { category: 'Gas' } }] },
      { role: 'tool', name: 'get_total', callId: 'c1', result: { category: 'Gas', amount: '42.00' } },
    ]);
  });

  it('passes a tool error back to the model so it can explain', async () => {
    const { client, sent } = scripted(ask('get_total', { category: 5 }), { type: 'message', text: 'I could not read that.' });

    const reply = await agentWith(client, total).reply(conversation);

    expect(reply.text).toBe('I could not read that.');
    expect(sent[1].messages.at(-1)).toEqual({
      role: 'tool',
      name: 'get_total',
      callId: 'c1',
      result: { error: 'The argument "category" must be text.' },
    });
  });

  it('passes an unknown tool name back as an error', async () => {
    const { client, sent } = scripted(ask('delete_everything'), { type: 'message', text: 'Sorry.' });

    await agentWith(client, total).reply(conversation);

    expect(sent[1].messages.at(-1)).toMatchObject({ result: { error: 'There is no tool called "delete_everything".' } });
  });

  it('runs several tool calls from one model turn', async () => {
    const both: BackendReply = {
      type: 'tool_call',
      calls: [
        { id: 'a', name: 'get_total', arguments: { category: 'Gas' } },
        { id: 'b', name: 'get_total', arguments: { category: 'Food' } },
      ],
      modelSteps: [{ type: 'function_call' }, { type: 'function_call' }],
    };
    const { client, sent } = scripted(both, { type: 'message', text: 'Done.' });

    await agentWith(client, total).reply(conversation);

    expect(sent[1].messages.filter((message) => message.role === 'tool').map((message) => (message as { callId: string }).callId)).toEqual(['a', 'b']);
  });

  it('stops after 5 tool steps with a polite message', async () => {
    let runs = 0;
    const counting = defineTool({ name: 'loop', description: 'd', parameters: { type: 'object', properties: {} } }, async () => {
      runs++;
      return { ok: true };
    });
    const forever: ChatBackendClient = { send: async () => ask('loop') };

    const reply = await agentWith(forever, counting).reply(conversation);

    expect(runs).toBe(maxToolSteps);
    expect(reply.text).toContain("couldn't finish that");
  });

  it('turns an export result into a download attachment and hides the link from the model', async () => {
    const exporter = defineTool({ name: 'export_report', description: 'd', parameters: { type: 'object', properties: {} } }, async () => ({
      fileName: 'expenses-2026-03.xlsx',
      url: 'blob:http://localhost/abc',
      expenseCount: 3,
    }));
    const { client, sent } = scripted(ask('export_report'), { type: 'message', text: 'Here is your March report.' });

    const reply = await agentWith(client, exporter).reply(conversation);

    expect(reply.attachment).toEqual({ name: 'expenses-2026-03.xlsx', url: 'blob:http://localhost/abc' });
    const toolMessage = sent[1].messages.at(-1) as { result: Record<string, unknown> };
    expect(toolMessage.result['url']).toBeUndefined();
    expect(toolMessage.result['fileName']).toBe('expenses-2026-03.xlsx');
  });

  it('takes sources only from what the search tool returned', async () => {
    const search = defineTool({ name: 'search_documents', description: 'd', parameters: { type: 'object', properties: {} } }, async () => ({
      snippets: [
        { sourceLabel: 'Receipt 2026-03-15', sourceType: 'receipt', text: 'IEC bill', expenseId: 'exp-9' },
        { sourceLabel: 'electric-bill.pdf', sourceType: 'pdf', text: 'Total 120', expenseId: '' },
      ],
    }));
    const { client } = scripted(ask('search_documents'), { type: 'message', text: 'Source: Totally Made Up Receipt.pdf' });

    const reply = await agentWith(client, search).reply(conversation);

    expect(reply.sources).toEqual(['Receipt 2026-03-15', 'electric-bill.pdf']);
    expect(reply.sourceExpenseIds).toEqual({ 'Receipt 2026-03-15': 'exp-9' });
  });

  it('shows no sources when no document was used', async () => {
    const { client } = scripted(ask('get_total'), { type: 'message', text: 'x' });

    expect((await agentWith(client, total).reply(conversation)).sources).toBeUndefined();
  });

  it('attaches a comparison graph from the compare tool and hides the graph payload from the model', async () => {
    const charts = [
      {
        title: 'Spending by month',
        currency: 'ILS',
        kind: 'line',
        bars: [
          { label: 'Feb 2026', amount: '30.00', amountMinor: 3000 },
          { label: 'Mar 2026', amount: '80.00', amountMinor: 8000 },
        ],
      },
    ];
    const comparer = defineTool({ name: 'compare_spending', description: 'd', parameters: { type: 'object', properties: {} } }, async () => ({
      title: 'Spending by month',
      charts,
      rows: [],
    }));
    const { client, sent } = scripted(ask('compare_spending'), {
      type: 'message',
      text: 'March was higher than February.',
    });

    const reply = await agentWith(client, comparer).reply(conversation);

    expect(reply.charts).toEqual(charts);
    const toolMessage = sent[1].messages.at(-1) as { result: Record<string, unknown> };
    expect(toolMessage.result['charts']).toBeUndefined();
    expect(toolMessage.result['status']).toContain('comparison graph');
  });

  it('replaces a huge tool result with an error instead of sending it', async () => {
    const huge = defineTool({ name: 'huge', description: 'd', parameters: { type: 'object', properties: {} } }, async () => ({ text: 'x'.repeat(30_000) }));
    const { client, sent } = scripted(ask('huge'), { type: 'message', text: 'ok' });

    await agentWith(client, huge).reply(conversation);

    expect(sent[1].messages.at(-1)).toMatchObject({ result: { error: expect.stringContaining('too large') } });
  });

  it('stops cleanly when the person leaves the page', async () => {
    const controller = new AbortController();
    let toolRan = false;
    const spy = defineTool({ name: 'spy', description: 'd', parameters: { type: 'object', properties: {} } }, async () => {
      toolRan = true;
      return {};
    });
    const client: ChatBackendClient = {
      send: async () => {
        controller.abort();
        return ask('spy');
      },
    };

    await expect(agentWith(client, spy).reply(conversation, controller.signal)).rejects.toThrow();
    expect(toolRan).toBe(false);
  });

  it('lets a backend error through for the fallback to handle', async () => {
    const client: ChatBackendClient = { send: () => Promise.reject(new Error('down')) };

    await expect(agentWith(client).reply(conversation)).rejects.toThrow('down');
  });
});
