import { Expense } from '../models/expense';
import { ExpenseRepository } from '../repository/expense-repository';
import { FakeExpenseRepository } from '../repository/fake-expense-repository';
import { ExpenseService } from './expense-service';

const emptyRepository: ExpenseRepository = {
  list: () => Promise.resolve([]),
  add: (expense) => Promise.resolve(expense),
};

describe('ExpenseService.validate', () => {
  const service = new ExpenseService(emptyRepository);

  const validExpense: Expense = {
    id: 'exp-7',
    amountMinor: 1250,
    currency: 'USD',
    category: 'Food',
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
      'Currency is required.',
    );
    expect(service.validate({ ...validExpense, category: ' ' })).toContain(
      'Category is required.',
    );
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
