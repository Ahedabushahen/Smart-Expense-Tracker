import { apiUrl } from '../../../../core/api-url';
import { IdTokenProvider, bearerHeader, firebaseIdToken } from '../../../../core/id-token';
import { AiSuggestion, CategoryOption } from '../models/ai-suggestion';
import { AiSuggestionRepository } from './ai-suggestion-repository';

const suggestCategoryUrl = apiUrl('/ai/suggest-category');

type FetchFunction = (input: string, init?: RequestInit) => Promise<Response>;

/** Asks the local AI backend for a category. The page never sees any API key. */
export class HttpAiSuggestionRepository implements AiSuggestionRepository {
  constructor(
    private readonly fetchFunction: FetchFunction = (input, init) => fetch(input, init),
    private readonly getToken: IdTokenProvider = firebaseIdToken,
  ) {}

  async suggestCategory(note: string): Promise<AiSuggestion> {
    let response: Response;

    try {
      response = await this.fetchFunction(suggestCategoryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await bearerHeader(this.getToken)) },
        body: JSON.stringify({ note }),
      });
    } catch {
      throw new Error(
        'The AI backend is not reachable. Start it with "npm start" in the backend folder.',
      );
    }

    if (!response.ok) {
      throw new Error(`The AI backend could not suggest a category (status ${response.status}).`);
    }

    return toSuggestion(await response.json());
  }
}

function toSuggestion(value: unknown): AiSuggestion {
  const data = value as Partial<AiSuggestion> | null;

  if (
    !data ||
    typeof data.category !== 'string' ||
    typeof data.confidence !== 'number' ||
    typeof data.source !== 'string' ||
    typeof data.message !== 'string'
  ) {
    throw new Error('The AI backend sent an answer the app could not read.');
  }

  return {
    category: data.category,
    confidence: data.confidence,
    source: data.source,
    message: data.message,
    options: toOptions(data.options),
  };
}

/** Keeps only well-formed options, at most three. A missing list means no options. */
function toOptions(value: unknown): CategoryOption[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(
      (option): option is CategoryOption =>
        typeof option?.category === 'string' &&
        option.category !== '' &&
        typeof option.confidence === 'number' &&
        typeof option.message === 'string',
    )
    .slice(0, 3)
    .map(({ category, confidence, message }) => ({ category, confidence, message }));
}
