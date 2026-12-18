import { EmbeddingError } from './embedding-client';
import { HttpEmbeddingClient } from './http-embedding-client';

const vector = () => Array.from({ length: 768 }, () => 0.01);

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('HttpEmbeddingClient', () => {
  it('sends the texts and purpose with the sign-in token and returns the embeddings', async () => {
    const fetchFunction = vi.fn(async () => reply({ embeddings: [vector(), vector()] }));
    const client = new HttpEmbeddingClient(fetchFunction, async () => 'token-1');

    const result = await client.embed(['one', 'two'], 'document');

    expect(result).toHaveLength(2);
    const [url, init] = fetchFunction.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:8787/ai/embed');
    expect(JSON.parse(init.body as string)).toEqual({ texts: ['one', 'two'], purpose: 'document' });
    expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer token-1');
  });

  it('sends long lists in batches of 50 and keeps the order', async () => {
    const sizes: number[] = [];
    const fetchFunction = vi.fn(async (_url: string, init?: RequestInit) => {
      const { texts } = JSON.parse(init!.body as string) as { texts: string[] };
      sizes.push(texts.length);
      return reply({ embeddings: texts.map(() => vector()) });
    });
    const client = new HttpEmbeddingClient(fetchFunction, async () => 't');

    const result = await client.embed(Array.from({ length: 120 }, (_, index) => `text ${index}`), 'document');

    expect(sizes).toEqual([50, 50, 20]);
    expect(result).toHaveLength(120);
  });

  it('makes no request for an empty list', async () => {
    const fetchFunction = vi.fn();
    const client = new HttpEmbeddingClient(fetchFunction, async () => 't');

    expect(await client.embed([], 'document')).toEqual([]);
    expect(fetchFunction).not.toHaveBeenCalled();
  });

  it('turns a backend error into an EmbeddingError with its status and code', async () => {
    const client = new HttpEmbeddingClient(
      async () => reply({ error: 'Too many requests.', code: 'rate_limited' }, 429),
      async () => 't',
    );

    await expect(client.embed(['x'], 'query')).rejects.toMatchObject({
      message: 'Too many requests.',
      status: 429,
      code: 'rate_limited',
    });
  });

  it('says the service is not reachable when the request fails', async () => {
    const client = new HttpEmbeddingClient(async () => Promise.reject(new TypeError('fetch failed')), async () => 't');

    await expect(client.embed(['x'], 'query')).rejects.toMatchObject({ code: 'unreachable', status: 0 });
  });

  it('rejects an answer with the wrong number of embeddings or the wrong size', async () => {
    const wrongCount = new HttpEmbeddingClient(async () => reply({ embeddings: [vector()] }), async () => 't');
    const wrongSize = new HttpEmbeddingClient(async () => reply({ embeddings: [[1, 2, 3]] }), async () => 't');

    await expect(wrongCount.embed(['a', 'b'], 'query')).rejects.toBeInstanceOf(EmbeddingError);
    await expect(wrongSize.embed(['a'], 'query')).rejects.toMatchObject({ code: 'bad_reply' });
  });

  it('lets an abort through unchanged', async () => {
    const controller = new AbortController();
    controller.abort();
    const client = new HttpEmbeddingClient(async () => Promise.reject(new DOMException('aborted', 'AbortError')), async () => 't');

    await expect(client.embed(['x'], 'query', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});
