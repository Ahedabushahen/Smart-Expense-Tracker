import { DocumentChunk } from '../models/document-chunk';
import { FakeChunkRepository } from '../repository/fake-chunk-repository';
import { FakeEmbeddingClient, wordVector } from '../repository/fake-embedding-client';
import { ChunkSearch } from './chunk-search';

function chunk(id: string, text: string, label = `Note ${id}`): DocumentChunk {
  return {
    id,
    text,
    sourceType: 'note',
    sourceLabel: label,
    expenseId: `exp-${id}`,
    embedding: wordVector(text),
    createdAt: '2026-03-15T10:00:00.000Z',
  };
}

async function setup(texts: Record<string, string>) {
  const embedder = new FakeEmbeddingClient();
  const repository = new FakeChunkRepository();
  await repository.add(Object.entries(texts).map(([id, text]) => chunk(id, text)));
  return { embedder, repository, search: new ChunkSearch(embedder, repository, 0.2) };
}

describe('ChunkSearch', () => {
  it('returns the most similar chunks first, with their scores', async () => {
    const { search } = await setup({
      a: 'electric company monthly bill payment',
      b: 'birthday gift for my sister',
      c: 'electric bill march payment to the electric company',
    });

    const hits = await search.search('electric company bill payment');

    expect(hits.map((hit) => hit.chunk.id)).toEqual(['a', 'c']);
    expect(hits[0].score).toBeGreaterThan(hits[1].score);
    expect(hits[0].score).toBeLessThanOrEqual(1);
  });

  it('asks the backend for a query embedding, not a document one', async () => {
    const { search, embedder } = await setup({ a: 'electric bill' });

    await search.search('electric');

    expect(embedder.calls).toEqual([{ texts: ['electric'], purpose: 'query' }]);
  });

  it('returns an empty list for an unrelated question', async () => {
    const { search } = await setup({ a: 'electric company monthly bill payment' });

    expect(await search.search('zebra giraffe safari')).toEqual([]);
  });

  it('returns at most topK results, 4 by default', async () => {
    const texts = Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`c${index}`, `electric bill number ${index}`]));
    const { search } = await setup(texts);

    expect(await search.search('electric bill')).toHaveLength(4);
    expect(await search.search('electric bill', 2)).toHaveLength(2);
    expect(await search.search('electric bill', 20)).toHaveLength(8);
  });

  it('returns an empty list and makes no backend call when the person has no chunks', async () => {
    const { search, embedder } = await setup({});

    expect(await search.search('anything')).toEqual([]);
    expect(embedder.calls).toEqual([]);
  });

  it('returns nothing, without a backend call, for an empty question', async () => {
    const { search, embedder } = await setup({ a: 'electric bill' });

    expect(await search.search('   ')).toEqual([]);
    expect(embedder.calls).toEqual([]);
  });

  it('ignores a damaged chunk whose embedding has the wrong size', async () => {
    const { search, repository } = await setup({ a: 'electric bill payment' });
    repository.chunks.push({ ...chunk('bad', 'electric bill payment'), embedding: [1, 2, 3] });

    const hits = await search.search('electric bill payment');

    expect(hits.map((hit) => hit.chunk.id)).toEqual(['a']);
  });

  it('only reads what the chunk repository gives it, which is the signed-in person\'s chunks', async () => {
    const { search, repository } = await setup({ a: 'electric bill payment' });
    const list = vi.spyOn(repository, 'list');

    await search.search('electric bill');

    expect(list).toHaveBeenCalledOnce();
  });
});
