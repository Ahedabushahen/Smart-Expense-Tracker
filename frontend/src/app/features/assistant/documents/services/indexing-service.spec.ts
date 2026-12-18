import { Expense } from '../../../expenses/models/expense';
import { FakeChunkRepository } from '../repository/fake-chunk-repository';
import { FakeEmbeddingClient } from '../repository/fake-embedding-client';
import { IndexingService } from './indexing-service';

const expense: Expense = {
  id: 'e1',
  amountMinor: 4550,
  currency: 'ILS',
  category: 'Groceries',
  place: '',
  note: 'Weekly shopping at the supermarket near home',
  spentOn: '2026-03-15',
};

function setup() {
  const embedder = new FakeEmbeddingClient();
  const chunks = new FakeChunkRepository();
  let counter = 0;
  const service = new IndexingService(embedder, chunks, () => new Date('2026-03-15T10:00:00.000Z'), () => `id-${(counter += 1)}`);
  return { embedder, chunks, service };
}

describe('IndexingService.indexExpense', () => {
  it('saves chunks for a meaningful note, with the expense id and a clear label', async () => {
    const { chunks, embedder, service } = setup();

    const count = await service.indexExpense(expense);

    expect(count).toBe(1);
    expect(chunks.chunks).toHaveLength(1);
    expect(chunks.chunks[0]).toMatchObject({
      id: 'id-1',
      text: expense.note,
      sourceType: 'note',
      sourceLabel: 'Note 2026-03-15, Groceries, 45.50 ILS',
      expenseId: 'e1',
      createdAt: '2026-03-15T10:00:00.000Z',
    });
    expect(chunks.chunks[0].embedding).toHaveLength(768);
    expect(embedder.calls).toEqual([{ texts: [expense.note], purpose: 'document' }]);
  });

  it('creates nothing for a very short note with no receipt text', async () => {
    const { chunks, embedder, service } = setup();

    expect(await service.indexExpense({ ...expense, note: 'coffee' })).toBe(0);
    expect(await service.indexExpense({ ...expense, note: '' })).toBe(0);

    expect(chunks.chunks).toEqual([]);
    expect(embedder.calls).toEqual([]);
  });

  it('indexes the receipt text as receipt chunks, with the note as note chunks, in one embedding call', async () => {
    const { chunks, embedder, service } = setup();

    await service.indexExpense(expense, 'ELECTRIC COMPANY\nTotal 450.00\nThank you for your payment.');

    expect(chunks.chunks.map((chunk) => chunk.sourceType)).toEqual(['note', 'receipt']);
    expect(chunks.chunks[1].sourceLabel).toBe('Receipt 2026-03-15, Groceries, 45.50 ILS');
    expect(chunks.chunks.every((chunk) => chunk.expenseId === 'e1')).toBe(true);
    expect(embedder.calls).toHaveLength(1);
  });

  it('indexes a short note when there is receipt text to go with it', async () => {
    const { chunks, service } = setup();

    await service.indexExpense({ ...expense, note: 'coffee' }, 'Aroma Cafe total 18.00');

    expect(chunks.chunks.map((chunk) => chunk.sourceType)).toEqual(['note', 'receipt']);
  });

  it('replaces the old note chunks when the expense is edited, and keeps the receipt chunks', async () => {
    const { chunks, service } = setup();
    await service.indexExpense(expense, 'Receipt text from the scan with enough words.');
    expect(chunks.chunks).toHaveLength(2);

    await service.indexExpense({ ...expense, note: 'A different note about the same shopping trip' });

    expect(chunks.chunks.map((chunk) => [chunk.sourceType, chunk.text])).toEqual([
      ['receipt', 'Receipt text from the scan with enough words.'],
      ['note', 'A different note about the same shopping trip'],
    ]);
  });

  it('replaces the receipt chunks when new receipt text is given', async () => {
    const { chunks, service } = setup();
    await service.indexExpense(expense, 'First scan text of the receipt.');

    await service.indexExpense(expense, 'Second scan text of the receipt.');

    expect(chunks.chunks.filter((chunk) => chunk.sourceType === 'receipt').map((chunk) => chunk.text)).toEqual([
      'Second scan text of the receipt.',
    ]);
    expect(chunks.chunks.filter((chunk) => chunk.sourceType === 'note')).toHaveLength(1);
  });

  it('removes the old note chunks when the note becomes too short', async () => {
    const { chunks, service } = setup();
    await service.indexExpense(expense);

    await service.indexExpense({ ...expense, note: 'x' });

    expect(chunks.chunks).toEqual([]);
  });

  it('only touches the chunks of that expense', async () => {
    const { chunks, service } = setup();
    await service.indexExpense({ ...expense, id: 'other', note: 'A note on another expense entirely' });

    await service.indexExpense(expense);

    expect(chunks.chunks.map((chunk) => chunk.expenseId).sort()).toEqual(['e1', 'other']);
  });

  it('never makes more than 12 chunks for one expense', async () => {
    const { chunks, service } = setup();
    const huge = Array.from({ length: 400 }, (_, index) => `Line ${index} of a very long receipt with many words.`).join('\n');

    await service.indexExpense(expense, huge);

    expect(chunks.chunks.length).toBeLessThanOrEqual(12);
    expect(chunks.chunks.length).toBeGreaterThan(1);
  });

  it('does not fail and shows nothing when the backend is off', async () => {
    const { chunks, embedder, service } = setup();
    embedder.failWith = new Error('The search service is not reachable.');

    await expect(service.indexExpense(expense)).resolves.toBe(0);
    expect(chunks.chunks).toEqual([]);
  });

  it('does not fail when saving the chunks fails', async () => {
    const { chunks, service } = setup();
    chunks.failWith = new Error('Firestore is down');

    await expect(service.indexExpense(expense)).resolves.toBe(0);
  });
});

describe('IndexingService.removeForExpense', () => {
  it('removes every chunk of that expense and nothing else', async () => {
    const { chunks, service } = setup();
    await service.indexExpense(expense, 'Receipt text for the first expense.');
    await service.indexExpense({ ...expense, id: 'e2', note: 'Another expense with a long enough note' });

    await service.removeForExpense('e1');

    expect(chunks.chunks.map((chunk) => chunk.expenseId)).toEqual(['e2']);
  });

  it('never throws', async () => {
    const { chunks, service } = setup();
    chunks.failWith = new Error('down');

    await expect(service.removeForExpense('e1')).resolves.toBeUndefined();
  });
});
