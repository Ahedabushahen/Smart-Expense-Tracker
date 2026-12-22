import { apiUrl } from '../../../../core/api-url';
import { IdTokenProvider, bearerHeader, firebaseIdToken } from '../../../../core/id-token';
import { embedBatchSize, embeddingDimensions } from '../document-limits';
import { EmbedPurpose, EmbeddingClient, EmbeddingError } from './embedding-client';

const embedUrl = apiUrl('/ai/embed');

type FetchFunction = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Asks the local backend for embeddings. The model key stays on the backend.
 * Long lists are sent in several requests, because the backend accepts a limited number of texts at once.
 */
export class HttpEmbeddingClient implements EmbeddingClient {
  constructor(
    private readonly fetchFunction: FetchFunction = (input, init) => fetch(input, init),
    private readonly getToken: IdTokenProvider = firebaseIdToken,
  ) {}

  async embed(texts: string[], purpose: EmbedPurpose, signal?: AbortSignal): Promise<number[][]> {
    const embeddings: number[][] = [];

    for (let start = 0; start < texts.length; start += embedBatchSize) {
      embeddings.push(...(await this.embedBatch(texts.slice(start, start + embedBatchSize), purpose, signal)));
    }

    return embeddings;
  }

  private async embedBatch(texts: string[], purpose: EmbedPurpose, signal?: AbortSignal): Promise<number[][]> {
    const headers = { 'Content-Type': 'application/json', ...(await bearerHeader(this.getToken)) };

    let response: Response;
    try {
      response = await this.fetchFunction(embedUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ texts, purpose }),
        signal,
      });
    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }

      throw new EmbeddingError('The search service is not reachable.', 0, 'unreachable');
    }

    if (!response.ok) {
      throw await toError(response);
    }

    const data = (await response.json().catch(() => null)) as { embeddings?: unknown } | null;
    const embeddings = data?.embeddings;

    if (
      !Array.isArray(embeddings) ||
      embeddings.length !== texts.length ||
      !embeddings.every((vector) => isVector(vector))
    ) {
      throw new EmbeddingError('The search service sent an answer the app could not read.', 502, 'bad_reply');
    }

    return embeddings as number[][];
  }
}

function isVector(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === embeddingDimensions &&
    value.every((number) => typeof number === 'number' && Number.isFinite(number))
  );
}

async function toError(response: Response): Promise<EmbeddingError> {
  let body: { error?: unknown; code?: unknown } = {};
  try {
    body = await response.json();
  } catch {
    // Keep the generic message.
  }

  return new EmbeddingError(
    typeof body.error === 'string' ? body.error : `The search service could not answer (status ${response.status}).`,
    response.status,
    typeof body.code === 'string' ? body.code : '',
  );
}
