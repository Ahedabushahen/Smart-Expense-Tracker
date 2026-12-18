import { ChatBackendError } from '../agent/chat-wire';
import { ChatMessage } from '../models/chat-message';
import { ChatRepository } from './chat-repository';

const shortBreak = 'I need a short break, please try again in a minute.';
const signInAgain = 'Your sign-in has expired. Please sign out and sign in again.';

/**
 * Tries the real assistant first. When the backend is off or broken, the offline greeting answers instead,
 * so the chat never crashes. When the backend gives a clear reason (too many messages, a message that is too
 * long, a daily limit), that reason is shown, because an offline answer would not help.
 */
export class FallbackChatRepository implements ChatRepository {
  constructor(
    private readonly primary: ChatRepository,
    private readonly fallback: ChatRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async reply(messages: ChatMessage[], options?: { signal?: AbortSignal }): Promise<ChatMessage> {
    try {
      return await this.primary.reply(messages, options);
    } catch (error) {
      // The person left the page: nothing to show.
      if (options?.signal?.aborted) {
        throw error;
      }

      const explanation = explain(error);
      if (explanation !== null) {
        return { id: crypto.randomUUID(), role: 'assistant', text: explanation, sentAt: this.now().toISOString() };
      }

      return this.fallback.reply(messages, options);
    }
  }
}

/** The words to show for a problem the person can act on, or null when the offline answer is the better choice. */
function explain(error: unknown): string | null {
  if (!(error instanceof ChatBackendError)) {
    return null;
  }

  if (error.code === 'rate_limited') {
    return shortBreak;
  }

  if (error.code === 'daily_cap' || error.code === 'model_busy' || error.code === 'model_quota') {
    return error.message;
  }

  if (error.status === 401) {
    return signInAgain;
  }

  // 400 (a message that is too long, a conversation that is too long) has a clear, safe message.
  return error.status === 400 || error.status === 413 ? error.message : null;
}
