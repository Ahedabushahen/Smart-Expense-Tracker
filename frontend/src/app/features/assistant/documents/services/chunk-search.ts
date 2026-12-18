import { DocumentChunk } from '../models/document-chunk';
import { ChunkRepository } from '../repository/chunk-repository';
import { EmbeddingClient } from '../repository/embedding-client';
import { defaultSearchResults, minSimilarity } from '../document-limits';
import { cosineSimilarity } from './cosine-similarity';

export interface SearchHit {
  chunk: DocumentChunk;
  /** From -1 to 1. Bigger means closer in meaning to the question. */
  score: number;
}

/**
 * Finds the pieces of a person's own documents that are closest in meaning to a question.
 * It only reads the signed-in person's chunks, because the chunk repository does.
 *
 * It loads all of a person's chunks and ranks them here. That is fine for one person's notes and
 * files. A very large number of chunks would need a server-side vector index, which is out of scope.
 */
export class ChunkSearch {
  constructor(
    private readonly embedder: EmbeddingClient,
    private readonly chunks: ChunkRepository,
    private readonly threshold: number = minSimilarity,
  ) {}

  async search(query: string, topK: number = defaultSearchResults, signal?: AbortSignal): Promise<SearchHit[]> {
    const question = query.trim();
    if (question === '' || topK < 1) {
      return [];
    }

    const all = await this.chunks.list();
    // Nothing to search: do not spend a backend call.
    if (all.length === 0) {
      return [];
    }

    const [queryVector] = await this.embedder.embed([question], 'query', signal);

    return all
      .map((chunk) => ({ chunk, score: cosineSimilarity(queryVector, chunk.embedding) }))
      .filter((hit) => hit.score >= this.threshold)
      .sort((left, right) => right.score - left.score)
      .slice(0, topK);
  }
}
