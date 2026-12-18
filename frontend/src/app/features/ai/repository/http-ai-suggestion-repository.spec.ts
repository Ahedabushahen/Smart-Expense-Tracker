import { HttpAiSuggestionRepository } from './http-ai-suggestion-repository';

type Fetch = ConstructorParameters<typeof HttpAiSuggestionRepository>[0];
const makeRepository = (fetchFunction: Fetch) => new HttpAiSuggestionRepository(fetchFunction, () => Promise.resolve('test-token'));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('HttpAiSuggestionRepository', () => {
  it('posts the note to the local backend and returns its suggestion', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const repository = makeRepository((url, init) => {
      calls.push({ url, init });
      return Promise.resolve(
        jsonResponse({
          category: 'Food & Dining',
          confidence: 0.7,
          source: 'keywords',
          message: 'ok',
          options: [
            { category: 'Food & Dining', confidence: 0.7, message: 'ok' },
            { category: 'Groceries', confidence: 0.4, message: 'maybe' },
          ],
        }),
      );
    });

    const suggestion = await repository.suggestCategory('Coffee');

    expect(suggestion.category).toBe('Food & Dining');
    expect(suggestion.options.map((option) => option.category)).toEqual(['Food & Dining', 'Groceries']);
    expect(calls[0]?.url).toBe('http://127.0.0.1:8787/ai/suggest-category');
    expect(calls[0]?.init?.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ note: 'Coffee' });
  });

  it('explains a backend outage instead of inventing a category', async () => {
    const repository = makeRepository(() => Promise.reject(new TypeError('fail')));

    await expect(repository.suggestCategory('Coffee')).rejects.toThrow('not reachable');
  });

  it('reports a backend error status', async () => {
    const repository = makeRepository(() =>
      Promise.resolve(jsonResponse({ error: 'bad' }, 400)),
    );

    await expect(repository.suggestCategory('Coffee')).rejects.toThrow('status 400');
  });

  it('drops malformed options and keeps at most three', async () => {
    const good = (category: string) => ({ category, confidence: 0.5, message: 'm' });
    const repository = makeRepository(() =>
      Promise.resolve(
        jsonResponse({
          category: 'Travel',
          confidence: 0.8,
          source: 'model',
          message: 'ok',
          options: [good('Travel'), { category: 5 }, good('Finance'), good('Housing'), good('Other')],
        }),
      ),
    );

    const suggestion = await repository.suggestCategory('Flight');

    expect(suggestion.options.map((option) => option.category)).toEqual(['Travel', 'Finance', 'Housing']);
  });

  it('treats a missing options list as no options', async () => {
    const repository = makeRepository(() =>
      Promise.resolve(jsonResponse({ category: '', confidence: 0.1, source: 'keywords', message: 'none' })),
    );

    expect((await repository.suggestCategory('zzz')).options).toEqual([]);
  });

  it('rejects an answer that does not look like a suggestion', async () => {
    const repository = makeRepository(() =>
      Promise.resolve(jsonResponse({ unexpected: true })),
    );

    await expect(repository.suggestCategory('Coffee')).rejects.toThrow('could not read');
  });

  it('sends the signed-in person\'s token', async () => {
    let headers: HeadersInit | undefined;
    const repository = makeRepository((_url, init) => {
      headers = init?.headers;
      return Promise.resolve(
        new Response(JSON.stringify({ category: 'Food', confidence: 0.7, source: 'keywords', message: 'm' })),
      );
    });

    await repository.suggestCategory('coffee');

    expect(headers).toMatchObject({ Authorization: 'Bearer test-token' });
  });
});
