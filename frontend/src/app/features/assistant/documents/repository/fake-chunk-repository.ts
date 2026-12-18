import { DocumentChunk } from '../models/document-chunk';
import { ChunkRepository, ChunkSource, matchesSource } from './chunk-repository';

/** Keeps chunks in memory, for tests and for working without Firestore. */
export class FakeChunkRepository implements ChunkRepository {
  chunks: DocumentChunk[] = [];
  failWith: Error | null = null;

  async add(chunks: DocumentChunk[]): Promise<void> {
    this.check();
    this.chunks.push(...chunks.map((chunk) => ({ ...chunk, embedding: [...chunk.embedding] })));
  }

  async list(): Promise<DocumentChunk[]> {
    this.check();
    return this.chunks.map((chunk) => ({ ...chunk, embedding: [...chunk.embedding] }));
  }

  async removeBySource(source: ChunkSource): Promise<void> {
    this.check();
    this.chunks = this.chunks.filter((chunk) => !matchesSource(chunk, source));
  }

  async removeAll(): Promise<void> {
    this.check();
    this.chunks = [];
  }

  private check(): void {
    if (this.failWith) {
      throw this.failWith;
    }
  }
}
