import { AiSuggestion } from '../models/ai-suggestion';

export interface AiSuggestionRepository {
  suggestCategory(note: string): Promise<AiSuggestion>;
}
