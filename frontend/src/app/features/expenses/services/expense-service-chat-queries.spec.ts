import { Expense } from '../models/expense';
import { ExpenseService } from './expense-service';

function expense(id: string, category: string, amountMinor: number, spentOn: string, currency = 'ILS'): Expense {
  return { id, category, amountMinor, currency, spentOn, note: '' };
}

function serviceWith(expenses: Expense[]): ExpenseService {
  return new ExpenseService({
    list: () => Promise.resolve([...expenses]),
    add: (added) => Promise.resolve(added),
    update: (updated) => Promise.resolve(updated),
    remove: () => Promise.resolve(),
  });
}

describe('ExpenseService.totalsForCategory', () => {
  const service = serviceWith([
    expense('1', 'Car & Transportation', 2000, '2026-03-05'),
    expense('2', 'Car & Transportation', 1500, '2026-03-20'),
    expense('3', 'Car & Transportation', 900, '2026-03-21', 'USD'),
    expense('4', 'Groceries', 4000, '2026-03-06'),
    expense('5', 'Car & Transportation', 7000, '2026-04-01'),
  ]);

  it('returns one row per currency for a category with expenses', async () => {
    expect(await service.totalsForCategory(2026, 3, 'Car & Transportation')).toEqual([
      { currency: 'ILS', amountMinor: 3500 },
      { currency: 'USD', amountMinor: 900 },
    ]);
  });

  it('returns an empty list for a category with no expenses that month', async () => {
    expect(await service.totalsForCategory(2026, 3, 'Travel')).toEqual([]);
    expect(await service.totalsForCategory(2026, 5, 'Groceries')).toEqual([]);
  });

  it('treats an empty category as all categories', async () => {
    expect(await service.totalsForCategory(2026, 3, '')).toEqual(await service.totalsForMonth(2026, 3));
    expect(await service.totalsForCategory(2026, 3, '   ')).toEqual(await service.totalsForMonth(2026, 3));
  });

  it('ignores capital letters and surrounding spaces', async () => {
    expect(await service.totalsForCategory(2026, 3, '  GROCERIES ')).toEqual([{ currency: 'ILS', amountMinor: 4000 }]);
  });

  it('returns nothing for an impossible month', async () => {
    expect(await service.totalsForCategory(2026, 13, 'Groceries')).toEqual([]);
  });
});

describe('ExpenseService.summaryForMonth', () => {
  const service = serviceWith([
    expense('1', 'Groceries', 4000, '2026-03-06'),
    expense('2', 'Groceries', 1000, '2026-03-07'),
    expense('3', 'Travel', 9000, '2026-03-08'),
    expense('4', 'Housing', 300, '2026-03-09'),
    expense('5', 'Groceries', 500, '2026-03-10', 'USD'),
    expense('6', 'Groceries', 999, '2026-04-10'),
  ]);

  it('returns one row per category and currency with a count', async () => {
    expect(await service.summaryForMonth(2026, 3)).toEqual([
      { category: 'Travel', currency: 'ILS', amountMinor: 9000, count: 1 },
      { category: 'Groceries', currency: 'ILS', amountMinor: 5000, count: 2 },
      { category: 'Housing', currency: 'ILS', amountMinor: 300, count: 1 },
      { category: 'Groceries', currency: 'USD', amountMinor: 500, count: 1 },
    ]);
  });

  it('sorts largest first within a currency and never adds currencies together', async () => {
    const rows = await service.summaryForMonth(2026, 3);
    const ils = rows.filter((row) => row.currency === 'ILS').map((row) => row.amountMinor);

    expect(ils).toEqual([...ils].sort((a, b) => b - a));
    expect(rows.find((row) => row.currency === 'USD')?.amountMinor).toBe(500);
  });

  it('groups categories that differ only by capital letters', async () => {
    const mixed = serviceWith([expense('1', 'Food', 100, '2026-03-01'), expense('2', 'food', 200, '2026-03-02')]);

    expect(await mixed.summaryForMonth(2026, 3)).toEqual([
      { category: 'Food', currency: 'ILS', amountMinor: 300, count: 2 },
    ]);
  });

  it('returns an empty list for an empty month', async () => {
    expect(await service.summaryForMonth(2026, 7)).toEqual([]);
  });
});

describe('ExpenseService.historyForMonths', () => {
  const service = serviceWith([
    expense('1', 'Groceries', 1000, '2025-12-10'),
    expense('2', 'Groceries', 2000, '2026-02-10'),
    expense('3', 'Travel', 5000, '2026-02-11'),
  ]);

  it('returns the months ending at the given month, oldest first, across the year boundary', async () => {
    const history = await service.historyForMonths(2026, 2, 3);

    expect(history.map(({ year, month }) => [year, month])).toEqual([
      [2025, 12],
      [2026, 1],
      [2026, 2],
    ]);
    expect(history[0].rows).toEqual([{ category: 'Groceries', currency: 'ILS', amountMinor: 1000, count: 1 }]);
    expect(history[2].rows.map((row) => row.category)).toEqual(['Travel', 'Groceries']);
  });

  it('keeps months with no expenses, with empty rows', async () => {
    const history = await service.historyForMonths(2026, 2, 3);

    expect(history[1]).toEqual({ year: 2026, month: 1, rows: [] });
  });

  it('caps the count at 12 months', async () => {
    const history = await service.historyForMonths(2026, 6, 50);

    expect(history).toHaveLength(12);
    expect([history[0].year, history[0].month]).toEqual([2025, 7]);
  });

  it('returns an empty list for a count below 1 or a bad month', async () => {
    expect(await service.historyForMonths(2026, 2, 0)).toEqual([]);
    expect(await service.historyForMonths(2026, 2, -3)).toEqual([]);
    expect(await service.historyForMonths(2026, 13, 3)).toEqual([]);
    expect(await service.historyForMonths(2026, 2, Number.NaN)).toEqual([]);
  });
});

describe('ExpenseService.findById', () => {
  it('finds a saved expense, or null', async () => {
    const service = serviceWith([expense('abc', 'Food', 100, '2026-03-01')]);

    expect((await service.findById('abc'))?.category).toBe('Food');
    expect(await service.findById('missing')).toBeNull();
  });
});
