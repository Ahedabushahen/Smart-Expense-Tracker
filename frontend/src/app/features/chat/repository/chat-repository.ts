import { InjectionToken } from '@angular/core';
import { ChatMessage } from '../models/chat-message';

/**
 * How the chat gets an assistant reply.
 * It receives the whole conversation so far and returns the next assistant message.
 * The page does not know if the reply is a fixed greeting, a fake, or a real model behind the backend.
 */
export interface ChatRepository {
  /** `options.signal` stops the work when the person leaves the page. */
  reply(messages: ChatMessage[], options?: { signal?: AbortSignal }): Promise<ChatMessage>;
}

/** What the chat page asks Angular for, because an interface cannot be injected by itself. */
export const CHAT_REPOSITORY = new InjectionToken<ChatRepository>('CHAT_REPOSITORY');
