import { Expense } from '../models/expense';
import { ExpenseRepository } from '../repository/expense-repository';
import { FakeExpenseRepository } from '../repository/fake-expense-repository';
import { ExpenseService } from './expense-service';

const emptyRepository: ExpenseRepository = {
  list: () => Promise.resolve([]),
  add: (expense) => Promise.resolve(expense),
  update: (expense) => Promise.resolve(expense),
  remove: () => Promise.resolve(),
};

describe('ExpenseService.validate', () => {
  const service = new ExpenseService(emptyRepository);

  const validExpense: Expense = {
    id: 'exp-7',
    amountMinor: 1250,
    currency: 'USD',
    category: 'Food',
    place: '',
    note: '',
    spentOn: '2026-03-15',
  };

  it('accepts 1250 USD on a real date with a category', () => {
    expect(service.validate(validExpense)).toEqual([]);
  });

  it('rejects zero, negative, and decimal amounts', () => {
    expect(service.validate({ ...validExpense, amountMinor: 0 })).not.toEqual([]);
    expect(service.validate({ ...validExpense, amountMinor: -100 })).not.toEqual([]);
    expect(service.validate({ ...validExpense, amountMinor: 12.5 })).not.toEqual([]);
  });

  it('rejects a blank currency or category', () => {
    expect(service.validate({ ...validExpense, currency: '   ' })).toContain(
      'Currency must be ILS or USD.',
    );
    expect(service.validate({ ...validExpense, category: ' ' })).toContain(
      'Category is required.',
    );
  });

  it('rejects oversized text fields', () => {
    expect(service.validate({ ...validExpense, category: 'x'.repeat(81) })).toContain('Category is too long.');
    expect(service.validate({ ...validExpense, place: 'x'.repeat(81) })).toContain('Place is too long.');
    expect(service.validate({ ...validExpense, note: 'x'.repeat(501) })).toContain('Note is too long.');
  });

  it('rejects a date that is not a real calendar day', () => {
    expect(service.validate({ ...validExpense, spentOn: '2026-02-31' })).toContain(
      'Spent on must be a real date in YYYY-MM-DD form.',
    );
  });
});

describe('ExpenseService.expensesForMonth', () => {
  const repository = new FakeExpenseRepository();
  const service = new ExpenseService(repository);

  it('returns the two ILS rows and the one USD row for March 2026', async () => {
    const expenses = await service.expensesForMonth(2026, 3);

    expect(expenses.map((expense) => expense.id)).toEqual(['exp-1', 'exp-2', 'exp-3']);
    expect(expenses.map((expense) => expense.currency)).toEqual(['ILS', 'ILS', 'USD']);
  });

  it('returns only the April 2026 rows', async () => {
    const expenses = await service.expensesForMonth(2026, 4);

    expect(expenses.map((expense) => expense.id)).toEqual(['exp-4', 'exp-5', 'exp-6']);
  });

  it('returns no rows for month 13', async () => {
    expect(await service.expensesForMonth(2026, 13)).toEqual([]);
  });

  it('leaves all six sample rows stored after filtering', async () => {
    await service.expensesForMonth(2026, 3);

    expect(await repository.list()).toHaveLength(6);
  });
});

describe('ExpenseService.totalsForMonth', () => {
  const service = new ExpenseService(new FakeExpenseRepository());

  async function totalsByCurrency(year: number, month: number): Promise<Record<string, number>> {
    const totals = await service.totalsForMonth(year, month);
    return Object.fromEntries(totals.map((total) => [total.currency, total.amountMinor]));
  }

  it('totals March 2026 as 2050 ILS and 500 USD', async () => {
    expect(await totalsByCurrency(2026, 3)).toEqual({ ILS: 2050, USD: 500 });
  });

  it('totals April 2026 as 2750 ILS and 300 USD', async () => {
    expect(await totalsByCurrency(2026, 4)).toEqual({ ILS: 2750, USD: 300 });
  });

  it('returns no totals for a month with no expenses', async () => {
    expect(await service.totalsForMonth(2026, 1)).toEqual([]);
  });
});

describe('ExpenseService edit and delete', () => {
  function setup() {
    const repository = new FakeExpenseRepository();
    return { repository, service: new ExpenseService(repository) };
  }

  const march = (service: ExpenseService) => service.expensesForMonth(2026, 3);

  it('updates an expense and keeps its id', async () => {
    const { service } = setup();
    const [first] = await march(service);

    await service.update({ ...first!, amountMinor: 9900, category: 'Groceries', note: 'Weekly shop' });

    const updated = (await march(service)).find((expense) => expense.id === first!.id);
    expect(updated).toMatchObject({ amountMinor: 9900, category: 'Groceries', note: 'Weekly shop' });
    expect(await march(service)).toHaveLength(3);
  });

  it('moves an expense to another month when its date changes', async () => {
    const { service } = setup();
    const [first] = await march(service);

    await service.update({ ...first!, spentOn: '2026-04-02' });

    expect(await march(service)).toHaveLength(2);
    expect(await service.expensesForMonth(2026, 4)).toHaveLength(4);
  });

  it('refuses invalid data and never changes the saved expense', async () => {
    const { service } = setup();
    const [first] = await march(service);

    await expect(service.update({ ...first!, amountMinor: 0 })).rejects.toThrow('Amount must be');
    await expect(service.update({ ...first!, category: ' ' })).rejects.toThrow('Category is required');
    await expect(service.update({ ...first!, spentOn: '2026-02-31' })).rejects.toThrow('real date');

    expect((await march(service)).find((expense) => expense.id === first!.id)).toEqual(first);
  });

  it('refuses to edit an expense with no id or that no longer exists', async () => {
    const { service } = setup();
    const [first] = await march(service);

    await expect(service.update({ ...first!, id: '' })).rejects.toThrow('saved expense');
    await expect(service.update({ ...first!, id: 'gone' })).rejects.toThrow('no longer exists');
  });

  it('deletes one expense and leaves the others', async () => {
    const { service } = setup();
    const [first] = await march(service);

    await service.remove(first!.id);

    const left = await march(service);
    expect(left).toHaveLength(2);
    expect(left.some((expense) => expense.id === first!.id)).toBe(false);
  });

  it('updates the totals after an edit and after a delete', async () => {
    const { service } = setup();
    const [first] = await march(service);
    expect(first).toMatchObject({ currency: 'ILS', amountMinor: 1250 });

    await service.update({ ...first!, amountMinor: 2250 });
    expect(await service.totalsForMonth(2026, 3)).toContainEqual({ currency: 'ILS', amountMinor: 3050 });

    await service.remove(first!.id);
    expect(await service.totalsForMonth(2026, 3)).toContainEqual({ currency: 'ILS', amountMinor: 800 });
  });

  it('treats deleting an expense that is already gone as success, and rejects a blank id', async () => {
    const { service } = setup();

    await expect(service.remove('does-not-exist')).resolves.toBeUndefined();
    await expect(service.remove('  ')).rejects.toThrow('saved expense');
  });
});

describe('ExpenseService years', () => {
  const service = new ExpenseService({
    ...emptyRepository,
    list: () =>
      Promise.resolve([
        { id: 'a', amountMinor: 100, currency: 'ILS', category: 'Food', place: '', note: '', spentOn: '2026-03-01' },
        { id: 'b', amountMinor: 100, currency: 'ILS', category: 'Food', place: '', note: '', spentOn: '2024-12-31' },
        { id: 'c', amountMinor: 100, currency: 'ILS', category: 'Food', place: '', note: '', spentOn: '2026-11-30' },
      ]),
  });

  it('returns only the expenses of the chosen year', async () => {
    expect((await service.expensesForYear(2026)).map((expense) => expense.id)).toEqual(['a', 'c']);
    expect(await service.expensesForYear(2025)).toEqual([]);
    expect(await service.expensesForYear(Number.NaN)).toEqual([]);
  });

  it('lists the years that have expenses, newest first', async () => {
    expect(await service.yearsWithExpenses()).toEqual([2026, 2024]);
  });
});
