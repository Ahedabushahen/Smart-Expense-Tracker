import { ChunkSourceType, DocumentChunk } from '../models/document-chunk';

/**
 * Which chunks to remove: everything with one label (a file), or everything that belongs to one expense.
 * Add `sourceType` to remove only that kind, for example only an expense's note and not its receipt.
 */
export type ChunkSource =
  | { sourceLabel: string; sourceType?: ChunkSourceType }
  | { expenseId: string; sourceType?: ChunkSourceType };

/** Where the person's chunks are kept. Every operation only touches the signed-in person's own chunks. */
export interface ChunkRepository {
  add(chunks: DocumentChunk[]): Promise<void>;
  list(): Promise<DocumentChunk[]>;
  removeBySource(source: ChunkSource): Promise<void>;
  removeAll(): Promise<void>;
}

/** True when a chunk is one of those the source describes. */
export function matchesSource(chunk: DocumentChunk, source: ChunkSource): boolean {
  const same = 'sourceLabel' in source ? chunk.sourceLabel === source.sourceLabel : chunk.expenseId === source.expenseId;
  return same && (source.sourceType === undefined || chunk.sourceType === source.sourceType);
}
