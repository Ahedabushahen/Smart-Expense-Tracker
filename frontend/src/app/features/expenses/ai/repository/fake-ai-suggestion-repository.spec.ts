import { defaultCategories } from '../models/categories';
import { FakeAiSuggestionRepository } from './fake-ai-suggestion-repository';

describe('FakeAiSuggestionRepository', () => {
  const repository = new FakeAiSuggestionRepository();

  it('suggests categories from the default list using keywords', async () => {
    expect((await repository.suggestCategory('Coffee with Dana')).category).toBe('Food & Dining');
    expect((await repository.suggestCategory('taxi to the airport')).category).toBe('Car & Transportation');
    expect((await repository.suggestCategory('Monthly rent')).category).toBe('Housing');
    expect((await repository.suggestCategory('pharmacy')).category).toBe('Health & Medical');
  });

  it('returns up to three ranked options, all from the default list', async () => {
    const suggestion = await repository.suggestCategory('pharmacy and coffee near the bus stop');

    expect(suggestion.options).toHaveLength(3);
    expect(suggestion.category).toBe(suggestion.options[0]?.category);
    for (const option of suggestion.options) {
      expect(defaultCategories).toContain(option.category as (typeof defaultCategories)[number]);
    }
  });

  it('ranks the category with more keyword hits first', async () => {
    const suggestion = await repository.suggestCategory('hotel and flight, then coffee');

    expect(suggestion.options[0]?.category).toBe('Travel');
  });

  it('matches ignoring capital letters and punctuation', async () => {
    const suggestion = await repository.suggestCategory('LUNCH!!');

    expect(suggestion.category).toBe('Food & Dining');
    expect(suggestion.source).toBe('keywords');
  });

  it('does not match a keyword inside a longer word', async () => {
    // "bus" must not match inside "business" or "busy".
    const trip = await repository.suggestCategory('business trip');
    expect(trip.options.map((option) => option.category).sort()).toEqual(['Business', 'Travel']);
    expect((await repository.suggestCategory('busy')).category).toBe('');
  });

  it('suggests categories from Hebrew notes', async () => {
    expect((await repository.suggestCategory('קפה עם דנה')).category).toBe('Food & Dining');
    expect((await repository.suggestCategory('תשלום ארנונה')).category).toBe('Housing');
    expect((await repository.suggestCategory('בית מרקחת')).category).toBe('Health & Medical');
    expect((await repository.suggestCategory('כרטיס לקולנוע')).category).toBe('Entertainment & Leisure');
  });

  it('matches a Hebrew word with a one-letter prefix, but not inside a longer word', async () => {
    expect((await repository.suggestCategory('בקפה')).category).toBe('Food & Dining');
    expect((await repository.suggestCategory('לרופא')).category).toBe('Health & Medical');
    expect((await repository.suggestCategory('קפהוש')).category).toBe('');
  });

  it('returns an empty category, no options, and a clear message for an unmatched note', async () => {
    const suggestion = await repository.suggestCategory('birthday present');

    expect(suggestion.category).toBe('');
    expect(suggestion.options).toEqual([]);
    expect(suggestion.confidence).toBeLessThan(0.5);
    expect(suggestion.message).toContain('No category');
  });
});
