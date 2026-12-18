import { ChatAgent } from '../agent/chat-agent';
import { ChatMessage } from '../models/chat-message';
import { ChatRepository } from './chat-repository';

/** Replies with the real assistant: the model behind the backend, with the app's tools. */
export class HttpChatRepository implements ChatRepository {
  constructor(private readonly agent: ChatAgent) {}

  reply(messages: ChatMessage[], options?: { signal?: AbortSignal }): Promise<ChatMessage> {
    return this.agent.reply(messages, options?.signal);
  }
}
