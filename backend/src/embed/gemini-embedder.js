import { limits as defaultLimits } from '../limits/limits.js';
import { ModelError } from '../chat/gemini-chat.js';

const embeddingModel = 'gemini-embedding-001';
const batchUrl = `https://generativelanguage.googleapis.com/v1beta/models/${embeddingModel}:batchEmbedContents`;

/**
 * Builds the function that turns texts into embedding vectors with Gemini.
 * `embed(texts, purpose)` returns one vector per text, in the same order. `purpose` is "document" for
 * text that will be searched, or "query" for the question. Nothing is stored here.
 * Vectors are scaled to length 1, which Google does not do for sizes below 3072.
 */
export function createGeminiEmbedder({ apiKey, fetchFunction = fetch, limits = defaultLimits } = {}) {
  return async function embed(texts, purpose = 'document') {
    let response;
    try {
      response = await fetchFunction(batchUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: `models/${embeddingModel}`,
            content: { parts: [{ text }] },
            taskType: purpose === 'query' ? 'RETRIEVAL_QUERY' : 'RETRIEVAL_DOCUMENT',
            outputDimensionality: limits.embeddingDimensions,
          })),
        }),
        signal: AbortSignal.timeout(limits.modelTimeoutMs),
      });
    } catch {
      throw new ModelError('The search index could not be reached. Please try again.');
    }

    if (response.status === 429 || response.status === 503) {
      throw new ModelError('The search index is busy right now. Please try again in a minute.', response.status, 'model_busy');
    }

    if (response.status === 402) {
      throw new ModelError('Search is out of credit. Whoever runs the app needs to check the billing of the model key.', 503, 'model_quota');
    }

    if (!response.ok) {
      throw new ModelError(`The search index could not answer (status ${response.status}).`);
    }

    const embeddings = (await response.json())?.embeddings;
    if (!Array.isArray(embeddings) || embeddings.length !== texts.length) {
      throw new ModelError('The search index gave an unexpected answer.');
    }

    return embeddings.map((item) => {
      const values = item?.values;
      if (!Array.isArray(values) || values.length !== limits.embeddingDimensions || !values.every(Number.isFinite)) {
        throw new ModelError('The search index gave an unexpected answer.');
      }

      return normalize(values);
    });
  };
}

function normalize(values) {
  const length = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  return length === 0 ? values : values.map((value) => value / length);
}
