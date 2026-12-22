import { apiUrl } from '../../../../core/api-url';
import { IdTokenProvider, bearerHeader, firebaseIdToken } from '../../../../core/id-token';
import { BackendReply, ChatBackendClient, ChatBackendError, ToolCall, WireMessage } from './chat-wire';

const chatUrl = apiUrl('/ai/chat');

type FetchFunction = (input: string, init?: RequestInit) => Promise<Response>;

/** Sends the conversation to the local backend. The model key never reaches the browser. */
export class HttpChatBackendClient implements ChatBackendClient {
  constructor(
    private readonly fetchFunction: FetchFunction = (input, init) => fetch(input, init),
    private readonly getToken: IdTokenProvider = firebaseIdToken,
  ) {}

  async send(
    request: { messages: WireMessage[]; tools: unknown[]; today: string },
    signal?: AbortSignal,
  ): Promise<BackendReply> {
    // A fresh token on every request: they expire, and the SDK refreshes them when needed.
    const headers = { 'Content-Type': 'application/json', ...(await bearerHeader(this.getToken)) };

    let response: Response;
    try {
      response = await this.fetchFunction(chatUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(request),
        signal,
      });
    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }

      throw new ChatBackendError('The assistant is not reachable.', 0, 'unreachable');
    }

    if (!response.ok) {
      throw await toError(response);
    }

    return toReply(await response.json().catch(() => null));
  }
}

async function toError(response: Response): Promise<ChatBackendError> {
  let body: { error?: unknown; code?: unknown } = {};
  try {
    body = await response.json();
  } catch {
    // Keep the generic message.
  }

  return new ChatBackendError(
    typeof body.error === 'string' ? body.error : `The assistant could not answer (status ${response.status}).`,
    response.status,
    typeof body.code === 'string' ? body.code : '',
  );
}

function toReply(value: unknown): BackendReply {
  const data = value as {
    type?: unknown;
    text?: unknown;
    calls?: unknown;
    modelSteps?: unknown;
  } | null;

  if (data?.type === 'message' && typeof data.text === 'string' && data.text.trim() !== '') {
    return { type: 'message', text: data.text };
  }

  if (data?.type === 'tool_call' && Array.isArray(data.calls) && Array.isArray(data.modelSteps)) {
    const calls = data.calls.filter(isToolCall).map(({ id, name, arguments: args }) => ({ id, name, arguments: args }));
    if (calls.length > 0) {
      return { type: 'tool_call', calls, modelSteps: data.modelSteps };
    }
  }

  throw new ChatBackendError('The assistant sent an answer the app could not read.', 502, 'bad_reply');
}

function isToolCall(value: unknown): value is ToolCall {
  const call = value as ToolCall | null;
  return typeof call?.id === 'string' && typeof call.name === 'string';
}
