import { AiSuggestion } from '../models/ai-suggestion';
import { AiSuggestionRepository } from '../repository/ai-suggestion-repository';
import { AiSuggestionService } from './ai-suggestion-service';

const answer: AiSuggestion = {
  category: 'Food',
  confidence: 0.9,
  source: 'test',
  message: 'From the test repository.',
  options: [],
};

function createService() {
  const notes: string[] = [];
  const repository: AiSuggestionRepository = {
    suggestCategory: (note) => {
      notes.push(note);
      return Promise.resolve(answer);
    },
  };

  return { service: new AiSuggestionService(repository), notes };
}

describe('AiSuggestionService', () => {
  it('never asks the repository for an empty or whitespace note', async () => {
    const { service, notes } = createService();

    await expect(service.suggest('')).rejects.toThrow('Write a note first');
    await expect(service.suggest('   ')).rejects.toThrow('Write a note first');
    expect(notes).toEqual([]);
  });

  it('never asks the repository for a note shorter than three characters', async () => {
    const { service, notes } = createService();

    await expect(service.suggest('ab')).rejects.toThrow('at least 3 characters');
    expect(notes).toEqual([]);
  });

  it('returns the repository suggestion unchanged for a valid note', async () => {
    const { service, notes } = createService();

    await expect(service.suggest('  Lunch with Dana  ')).resolves.toBe(answer);
    expect(notes).toEqual(['Lunch with Dana']);
  });

  it('lists validation messages without calling the repository', () => {
    const { service, notes } = createService();

    expect(service.validate('')).toHaveLength(1);
    expect(service.validate('lunch')).toEqual([]);
    expect(notes).toEqual([]);
  });
});
