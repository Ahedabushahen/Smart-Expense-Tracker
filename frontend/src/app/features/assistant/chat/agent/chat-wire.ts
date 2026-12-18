import { JsonValue } from '../tools/chat-tool';

/** A message as the backend wants it. These are not shown as chat bubbles. */
export type WireMessage =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string }
  /** The model's own steps (including its tool calls), sent back unchanged on the next request. */
  | { role: 'assistant'; modelSteps: unknown[] }
  | { role: 'tool'; name: string; callId: string; result: JsonValue };

export interface ToolCall {
  id: string;
  name: string;
  arguments: unknown;
}

export type BackendReply =
  | { type: 'message'; text: string }
  | { type: 'tool_call'; calls: ToolCall[]; modelSteps: unknown[] };

/** What the chat agent needs from the backend. A fake one is used in tests. */
export interface ChatBackendClient {
  send(
    request: { messages: WireMessage[]; tools: unknown[]; today: string },
    signal?: AbortSignal,
  ): Promise<BackendReply>;
}

/** The backend said no, or could not be used. `code` is "rate_limited", "daily_cap", "not_configured", and so on. */
export class ChatBackendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code = '',
  ) {
    super(message);
  }
}
