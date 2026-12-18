import { ChatBackendError } from '../agent/chat-wire';
import { ChatMessage } from '../models/chat-message';
import { ChatRepository } from './chat-repository';
import { FakeChatRepository } from './fake-chat-repository';
import { FallbackChatRepository } from './fallback-chat-repository';

const hi: ChatMessage[] = [{ id: 'u', role: 'user', text: 'hi', sentAt: '2026-03-15T08:00:00.000Z' }];
const answer = (text: string): ChatMessage => ({ id: 'a', role: 'assistant', text, sentAt: '2026-03-15T08:00:01.000Z' });
const failing = (error: unknown): ChatRepository => ({ reply: () => Promise.reject(error) });

describe('FallbackChatRepository', () => {
  it('uses the real assistant when it works', async () => {
    const repository = new FallbackChatRepository({ reply: async () => answer('From the model') }, new FakeChatRepository());

    expect((await repository.reply(hi)).text).toBe('From the model');
  });

  it('uses the offline greeting when the backend is unreachable, broken, or not set up', async () => {
    for (const error of [
      new ChatBackendError('down', 0, 'unreachable'),
      new ChatBackendError('not set up', 503, 'not_configured'),
      new ChatBackendError('oops', 500, 'error'),
      new ChatBackendError('bad', 502, 'bad_reply'),
      new Error('anything else'),
    ]) {
      const reply = await new FallbackChatRepository(failing(error), new FakeChatRepository()).reply(hi);

      expect(reply.text).toContain('How can I help with your expenses today?');
    }
  });

  it('shows a friendly short-break message on a rate limit', async () => {
    const reply = await new FallbackChatRepository(
      failing(new ChatBackendError('Too many requests.', 429, 'rate_limited')),
      new FakeChatRepository(),
    ).reply(hi);

    expect(reply.text).toBe('I need a short break, please try again in a minute.');
    expect(reply.role).toBe('assistant');
  });

  it('shows the reason for a daily cap, a busy model, and a message that is too long', async () => {
    const cases: [ChatBackendError, string][] = [
      [new ChatBackendError('The daily limit of 300 chat calls is reached.', 429, 'daily_cap'), 'The daily limit of 300 chat calls is reached.'],
      [new ChatBackendError('The assistant is busy.', 429, 'model_busy'), 'The assistant is busy.'],
      [new ChatBackendError('The assistant is out of credit.', 503, 'model_quota'), 'The assistant is out of credit.'],
      [new ChatBackendError('Your message is too long.', 400), 'Your message is too long.'],
    ];

    for (const [error, expected] of cases) {
      const reply = await new FallbackChatRepository(failing(error), new FakeChatRepository()).reply(hi);
      expect(reply.text).toBe(expected);
    }
  });

  it('asks for a new sign-in on 401', async () => {
    const reply = await new FallbackChatRepository(failing(new ChatBackendError('no', 401)), new FakeChatRepository()).reply(hi);

    expect(reply.text).toContain('sign in again');
  });

  it('rethrows when the person has left the page', async () => {
    const controller = new AbortController();
    controller.abort();
    const abort = new DOMException('Aborted', 'AbortError');

    await expect(
      new FallbackChatRepository(failing(abort), new FakeChatRepository()).reply(hi, { signal: controller.signal }),
    ).rejects.toBe(abort);
  });
});
