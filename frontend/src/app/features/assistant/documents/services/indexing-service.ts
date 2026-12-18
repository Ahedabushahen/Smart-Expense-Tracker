import { Expense } from '../../../expenses/models/expense';
import { ChunkSourceType, DocumentChunk } from '../models/document-chunk';
import { ChunkRepository } from '../repository/chunk-repository';
import { EmbeddingClient } from '../repository/embedding-client';
import { maxChunksPerExpense, minNoteChars } from '../document-limits';
import { splitText } from './split-text';

/** Receipt text longer than this is cut before it is split, so one huge scan cannot make a flood of chunks. */
const maxReceiptChars = 6000;

interface Planned {
  text: string;
  sourceType: ChunkSourceType;
  sourceLabel: string;
}

/**
 * Makes a person's notes and receipt text searchable.
 * Indexing is a bonus: it never makes saving an expense fail or wait. When the backend is off or a
 * call fails, indexing is skipped quietly and the expense stays as it is.
 */
export class IndexingService {
  constructor(
    private readonly embedder: EmbeddingClient,
    private readonly chunks: ChunkRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {}

  /**
   * Indexes an expense's note and, when given, its receipt text. Returns how many chunks were saved.
   * The note's old chunks are replaced. The receipt's old chunks are replaced only when new receipt
   * text is passed, so editing a note keeps the receipt that was scanned earlier.
   */
  async indexExpense(expense: Expense, receiptText?: string): Promise<number> {
    try {
      return await this.index(expense, receiptText);
    } catch {
      // Indexing is a bonus. The expense is already saved, so there is nothing to show or undo.
      return 0;
    }
  }

  /**
   * Removes everything indexed for an expense. Call it after an expense is deleted, so its text can no
   * longer be found. It never touches the expense itself.
   */
  async removeForExpense(expenseId: string): Promise<void> {
    try {
      await this.chunks.removeBySource({ expenseId });
    } catch {
      // The expense is already gone. Leftover chunks can be removed from "My documents".
    }
  }

  private async index(expense: Expense, receiptText: string | undefined): Promise<number> {
    const planned: Planned[] = [];
    const replaceReceipt = receiptText !== undefined && receiptText.trim() !== '';

    const place = expense.place.trim();
    const note = expense.note.trim();
    const searchable = [place, note].filter(Boolean).join('\n');
    const hasReceiptText = replaceReceipt;
    // A very short note says too little, unless there is a receipt text to go with it.
    if (searchable.length >= minNoteChars || (searchable !== '' && hasReceiptText)) {
      for (const text of splitText(searchable)) {
        planned.push({ text, sourceType: 'note', sourceLabel: labelFor('Note', expense) });
      }
    }

    if (replaceReceipt) {
      for (const text of splitText(receiptText.trim().slice(0, maxReceiptChars))) {
        planned.push({ text, sourceType: 'receipt', sourceLabel: labelFor('Receipt', expense) });
      }
    }

    const limited = planned.slice(0, maxChunksPerExpense);
    const embeddings = limited.length === 0 ? [] : await this.embedder.embed(limited.map((item) => item.text), 'document');

    // The new text is ready, so the old chunks can be replaced.
    await this.chunks.removeBySource({ expenseId: expense.id, sourceType: 'note' });
    if (replaceReceipt) {
      await this.chunks.removeBySource({ expenseId: expense.id, sourceType: 'receipt' });
    }

    if (limited.length === 0) {
      return 0;
    }

    const createdAt = this.now().toISOString();
    const made: DocumentChunk[] = limited.map((item, index) => ({
      id: this.newId(),
      text: item.text,
      sourceType: item.sourceType,
      sourceLabel: item.sourceLabel,
      expenseId: expense.id,
      embedding: embeddings[index],
      createdAt,
    }));

    await this.chunks.add(made);
    return made.length;
  }
}

/** A label the person recognizes, for example "Receipt 2026-03-15, Groceries, 45.50 ILS". */
function labelFor(kind: 'Note' | 'Receipt', expense: Expense): string {
  const amount = (expense.amountMinor / 100).toFixed(2);
  const label = `${kind} ${expense.spentOn}, ${expense.category}, ${amount} ${expense.currency}`;

  return label.slice(0, 200);
}
