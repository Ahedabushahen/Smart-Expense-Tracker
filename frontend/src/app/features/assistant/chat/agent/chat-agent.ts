import { ChatMessage } from '../models/chat-message';
import { ChatToolRegistry, JsonValue } from '../tools/chat-tool';
import { BackendReply, ChatBackendClient, WireMessage } from './chat-wire';
import { ToolExtras, extrasFromToolResult, resultForModel } from './tool-extras';

/** The most tool steps one reply may use before the agent gives up. */
export const maxToolSteps = 5;

const couldNotFinish = "Sorry, I couldn't finish that. Please try asking in a simpler way.";
const maxResultChars = 25_000;

/**
 * Talks to the model and runs the tools it asks for, in the browser, under the person's own sign-in:
 * send the conversation, run a requested tool, send its result back, and repeat until the model answers.
 * The model never reads the database. It asks, and the app runs the tool and returns the result.
 */
export class ChatAgent {
  constructor(
    private readonly backend: ChatBackendClient,
    private readonly tools: ChatToolRegistry,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async reply(conversation: ChatMessage[], signal?: AbortSignal): Promise<ChatMessage> {
    const wire: WireMessage[] = conversation.map((message): WireMessage =>
      message.role === 'user' ? { role: 'user', text: message.text } : { role: 'assistant', text: message.text },
    );
    const definitions = this.tools.definitions();
    const extras: ToolExtras[] = [];
    let toolSteps = 0;

    for (;;) {
      signal?.throwIfAborted();
      const answer = await this.backend.send({ messages: wire, tools: definitions, today: today(this.now()) }, signal);

      if (answer.type === 'message') {
        return this.finish(answer.text, extras);
      }

      if (toolSteps >= maxToolSteps) {
        return this.finish(couldNotFinish, []);
      }

      toolSteps++;
      wire.push({ role: 'assistant', modelSteps: answer.modelSteps });
      await this.runCalls(answer, wire, extras, signal);
    }
  }

  private async runCalls(
    answer: Extract<BackendReply, { type: 'tool_call' }>,
    wire: WireMessage[],
    extras: ToolExtras[],
    signal?: AbortSignal,
  ): Promise<void> {
    for (const call of answer.calls) {
      // If the person left the page, stop here and do not run more tools.
      signal?.throwIfAborted();
      const outcome = await this.tools.run(call.name, call.arguments);

      let result: JsonValue;
      if (outcome.ok) {
        extras.push(extrasFromToolResult(call.name, outcome.result));
        result = resultForModel(call.name, outcome.result);
      } else {
        // The model gets the error, so it can explain it in plain words.
        result = { error: outcome.error };
      }

      if (JSON.stringify(result).length > maxResultChars) {
        result = { error: 'The result was too large to read. Ask for a smaller range.' };
      }

      wire.push({ role: 'tool', name: call.name, callId: call.id, result });
    }
  }

  private finish(text: string, extras: ToolExtras[]): ChatMessage {
    const attachment = extras.map((extra) => extra.attachment).filter((item) => item !== undefined).at(-1);
    const sources = new Map<string, string>();
    for (const extra of extras) {
      for (const source of extra.sources ?? []) {
        sources.set(source.label, source.expenseId);
      }
    }

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      text,
      sentAt: this.now().toISOString(),
    };

    if (attachment) {
      message.attachment = attachment;
    }

    if (sources.size > 0) {
      message.sources = [...sources.keys()];
      const links = Object.fromEntries([...sources].filter(([, expenseId]) => expenseId !== ''));
      if (Object.keys(links).length > 0) {
        message.sourceExpenseIds = links;
      }
    }

    const charts = extras.map((extra) => extra.charts).filter((item) => item !== undefined).at(-1);
    if (charts && charts.length > 0) {
      message.charts = charts;
    }

    return message;
  }
}

/** The person's local date as YYYY-MM-DD, so "this month" means their month. */
function today(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
