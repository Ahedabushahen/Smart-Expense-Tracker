import { limits as defaultLimits } from '../limits/limits.js';
import { toInputSteps } from './chat-messages.js';

const interactionsUrl = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const defaultModel = 'gemini-4-hydrogen';
const modelStepTypes = new Set(['thought', 'function_call', 'model_output']);

/** A problem with the model call, with a status and a message that is safe to show the person. */
export class ModelError extends Error {
  constructor(message, status = 502, code = 'model_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * Builds the function that asks Gemini for the next step of a conversation.
 * Stateless: the whole conversation is sent each time with `store: false`, so Google does not keep it
 * for server-side chaining. The key stays in the backend. Only what the app sends here reaches Google.
 *
 * `chat({ system, messages, tools })` returns
 *   `{ type: 'message', text }` or `{ type: 'tool_call', calls: [{ id, name, arguments }], modelSteps }`,
 * plus `usage` with token counts (never any message text).
 */
export function createGeminiChat({
  apiKey,
  model = defaultModel,
  fetchFunction = fetch,
  limits = defaultLimits,
} = {}) {
  return async function chat({ system, messages, tools }) {
    let response;
    try {
      response = await fetchFunction(interactionsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          model,
          store: false,
          system_instruction: system,
          input: toInputSteps(messages),
          tools: tools.map((tool) => ({ type: 'function', ...tool })),
          generation_config: { max_output_tokens: limits.maxOutputTokens },
        }),
        signal: AbortSignal.timeout(limits.modelTimeoutMs),
      });
    } catch {
      throw new ModelError('The assistant could not be reached. Please try again.');
    }

    // 429 is a quota or rate limit; 503 is Google saying the model has too much demand. Both pass in a moment.
    if (response.status === 429 || response.status === 503) {
      throw new ModelError('The assistant is busy right now. Please try again in a minute.', response.status, 'model_busy');
    }

    // 402 or 403: the key has no credit left or is not allowed to use the model. Say so, in words that are safe to show.
    if (response.status === 402) {
      throw new ModelError('The assistant is out of credit. Whoever runs the app needs to check the billing of the model key.', 503, 'model_quota');
    }

    if (!response.ok) {
      // Only the status is kept. The body can repeat parts of the request.
      throw new ModelError(`The assistant could not answer (status ${response.status}).`);
    }

    return readInteraction(await response.json());
  };
}

/** Turns a model answer into either a final message or the tool calls it wants. */
export function readInteraction(interaction) {
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  const usage = readUsage(interaction?.usage);

  const calls = [];
  const modelSteps = [];

  for (const step of steps) {
    if (!modelStepTypes.has(step?.type)) {
      continue;
    }

    if (step.type === 'function_call' && typeof step.name === 'string') {
      const id = typeof step.id === 'string' && step.id !== '' ? step.id : `call_${calls.length + 1}`;
      calls.push({ id, name: step.name, arguments: isPlainObject(step.arguments) ? step.arguments : {} });
      modelSteps.push({ ...step, id });
    } else {
      modelSteps.push(step);
    }
  }

  if (calls.length > 0) {
    // The model's own steps go back to it unchanged on the next request (thought signatures need that).
    return { type: 'tool_call', calls, modelSteps, usage };
  }

  const text = steps
    .filter((step) => step?.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim();

  if (text === '') {
    throw new ModelError('The assistant gave no answer. Please try again.');
  }

  return { type: 'message', text, usage };
}

function readUsage(usage) {
  const number = (value) => (Number.isFinite(value) ? value : 0);
  return {
    inputTokens: number(usage?.total_input_tokens),
    outputTokens: number(usage?.total_output_tokens),
    thoughtTokens: number(usage?.total_thought_tokens),
    totalTokens: number(usage?.total_tokens),
  };
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
