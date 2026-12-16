import { AiSuggestion } from '../models/ai-suggestion';
import { AiSuggestionRepository } from '../repository/ai-suggestion-repository';

const minimumNoteLength = 3;

export class AiSuggestionService {
  constructor(private readonly repository: AiSuggestionRepository) {}

  /** Plain messages the form can show. An empty list means the note is acceptable. */
  validate(note: string): string[] {
    const trimmed = note.trim();

    if (trimmed === '') {
      return ['Write a note first so a category can be suggested.'];
    }

    if (trimmed.length < minimumNoteLength) {
      return [`The note must be at least ${minimumNoteLength} characters.`];
    }

    return [];
  }

  /** Asks the repository only when the note is acceptable; otherwise rejects with the first message. */
  async suggest(note: string): Promise<AiSuggestion> {
    const errors = this.validate(note);
    if (errors.length > 0) {
      throw new Error(errors[0]);
    }

    return this.repository.suggestCategory(note.trim());
  }
}
