/** Where a piece of text came from. */
export type ChunkSourceType = 'note' | 'receipt' | 'pdf' | 'excel';

/**
 * One searchable piece of a document: a few sentences of text and the numbers that stand for its meaning.
 * This is data only. It does not create embeddings and does not know where chunks are stored.
 */
export interface DocumentChunk {
  /** Identifies this chunk. */
  id: string;
  /** The piece of text, a few sentences long. */
  text: string;
  sourceType: ChunkSourceType;
  /** A short label shown to the person, such as "Receipt 2026-03-15" or "electric-bill.pdf". */
  sourceLabel: string;
  /** The related expense, or an empty string when the chunk does not belong to an expense. */
  expenseId: string;
  /** The list of numbers that represents the meaning of the text. */
  embedding: number[];
  /** When the chunk was made, as an ISO date-time string. */
  createdAt: string;
}
