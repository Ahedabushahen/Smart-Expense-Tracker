import { ChatBackendError } from './chat-wire';
import { HttpChatBackendClient } from './http-chat-backend-client';

const request = { messages: [{ role: 'user' as const, text: 'hi' }], tools: [], today: '2026-03-15' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const client = (fetchFunction: ConstructorParameters<typeof HttpChatBackendClient>[0]) =>
  new HttpChatBackendClient(fetchFunction, () => Promise.resolve('test-token'));

describe('HttpChatBackendClient', () => {
  it('posts the conversation with the sign-in token', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];

    await client((url, init) => {
      calls.push({ url, init });
      return Promise.resolve(json({ type: 'message', text: 'Hello!' }));
    }).send(request);

    expect(calls[0].url).toBe('http://127.0.0.1:8787/ai/chat');
    expect(calls[0].init?.method).toBe('POST');
    expect(calls[0].init?.headers).toMatchObject({ Authorization: 'Bearer test-token' });
    expect(JSON.parse(calls[0].init?.body as string)).toEqual(request);
  });

  it('asks for a fresh token on every request', async () => {
    let issued = 0;
    const instance = new HttpChatBackendClient(
      () => Promise.resolve(json({ type: 'message', text: 'ok' })),
      () => Promise.resolve(`token-${++issued}`),
    );

    await instance.send(request);
    await instance.send(request);

    expect(issued).toBe(2);
  });

  it('returns a message reply', async () => {
    const reply = await client(() => Promise.resolve(json({ type: 'message', text: 'Hello!' }))).send(request);

    expect(reply).toEqual({ type: 'message', text: 'Hello!' });
  });

  it('returns a tool call with its calls and model steps', async () => {
    const reply = await client(() =>
      Promise.resolve(
        json({
          type: 'tool_call',
          id: 'c1',
          name: 'get_month_summary',
          arguments: { year: 2026 },
          calls: [{ id: 'c1', name: 'get_month_summary', arguments: { year: 2026 } }],
          modelSteps: [{ type: 'function_call' }],
        }),
      ),
    ).send(request);

    expect(reply).toEqual({
      type: 'tool_call',
      calls: [{ id: 'c1', name: 'get_month_summary', arguments: { year: 2026 } }],
      modelSteps: [{ type: 'function_call' }],
    });
  });

  it('reports a backend error with its status and code', async () => {
    const error = await client(() =>
      Promise.resolve(json({ error: 'Too many requests.', code: 'rate_limited' }, 429)),
    )
      .send(request)
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(ChatBackendError);
    expect(error).toMatchObject({ status: 429, code: 'rate_limited', message: 'Too many requests.' });
  });

  it('reports an unreachable backend', async () => {
    const error = await client(() => Promise.reject(new TypeError('fetch failed'))).send(request).catch((caught) => caught);

    expect(error).toMatchObject({ status: 0, code: 'unreachable' });
  });

  it('rejects an answer it cannot read', async () => {
    for (const body of [{}, { type: 'message', text: '' }, { type: 'tool_call', calls: [], modelSteps: [] }, null]) {
      const error = await client(() => Promise.resolve(json(body))).send(request).catch((caught) => caught);
      expect(error).toMatchObject({ code: 'bad_reply' });
    }
  });

  it('passes the abort signal on, and lets an abort through unchanged', async () => {
    const controller = new AbortController();
    controller.abort();

    const error = await client((_url, init) => (init?.signal?.aborted ? Promise.reject(new DOMException('Aborted', 'AbortError')) : Promise.resolve(json({}))))
      .send(request, controller.signal)
      .catch((caught) => caught);

    expect(error).toMatchObject({ name: 'AbortError' });
  });
});
