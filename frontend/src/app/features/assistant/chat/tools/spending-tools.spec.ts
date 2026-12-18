import { Expense } from '../../../expenses/models/expense';
import { ExpenseService } from '../../../expenses/services/expense-service';
import { ChatToolRegistry } from './chat-tool';
import { createSpendingTools } from './spending-tools';

function expense(
  id: string,
  category: string,
  amountMinor: number,
  spentOn: string,
  currency = 'ILS',
  note = '',
  place = '',
): Expense {
  return { id, category, amountMinor, currency, spentOn, place, note };
}

function setup(expenses: Expense[]) {
  const service = new ExpenseService({
    list: () => Promise.resolve([...expenses]),
    add: (added) => Promise.resolve(added),
    update: (updated) => Promise.resolve(updated),
    remove: () => Promise.resolve(),
  });
  const now = () => new Date(2026, 2, 15); // 15 March 2026
  return new ChatToolRegistry(createSpendingTools(service, now));
}

const data = [
  expense('1', 'Car & Transportation', 20050, '2026-03-05', 'ILS', '', 'דלק מנטה קמערנארת דרכים בעם'),
  expense('2', 'Car & Transportation', 1000, '2026-03-06', 'USD'),
  expense('3', 'Groceries', 4000, '2026-03-07'),
  expense('4', 'Groceries', 3000, '2026-02-07', 'ILS', 'private note about rent'),
  expense('5', 'Groceries', 500, '2025-12-07'),
  expense('6', 'Car & Transportation', 14900, '2026-03-16', 'ILS', '', 'דלק מנטה קמערנארת דרכים בעם'),
];

describe('list_categories', () => {
  it('lists the distinct categories the person has used', async () => {
    expect(await setup(data).run('list_categories', {})).toEqual({
      ok: true,
      result: { categories: ['Car & Transportation', 'Groceries'] },
    });
  });
});

describe('list_places', () => {
  it('lists the distinct places the person has used', async () => {
    expect(await setup(data).run('list_places', {})).toEqual({
      ok: true,
      result: { places: ['דלק מנטה קמערנארת דרכים בעם'] },
    });
  });
});

describe('get_place_total', () => {
  it('totals every matching purchase at a place in the month, including a partial name', async () => {
    expect(await setup(data).run('get_place_total', { place: 'דלק מנטה', year: 2026, month: 3 })).toEqual({
      ok: true,
      result: {
        place: 'דלק מנטה',
        matchedPlaces: ['דלק מנטה קמערנארת דרכים בעם'],
        year: 2026,
        month: 3,
        count: 2,
        totals: [{ currency: 'ILS', amount: '349.50' }],
        expenses: [
          {
            spentOn: '2026-03-05',
            place: 'דלק מנטה קמערנארת דרכים בעם',
            category: 'Car & Transportation',
            currency: 'ILS',
            amount: '200.50',
          },
          {
            spentOn: '2026-03-16',
            place: 'דלק מנטה קמערנארת דרכים בעם',
            category: 'Car & Transportation',
            currency: 'ILS',
            amount: '149.00',
          },
        ],
      },
    });
  });

  it('returns an empty list when nothing matches that place', async () => {
    expect(await setup(data).run('get_place_total', { place: 'SuperPharm', year: 2026, month: 3 })).toEqual({
      ok: true,
      result: {
        place: 'SuperPharm',
        matchedPlaces: [],
        year: 2026,
        month: 3,
        count: 0,
        totals: [],
        expenses: [],
      },
    });
  });

  it('rejects an empty place', async () => {
    expect(await setup(data).run('get_place_total', { place: '  ', year: 2026, month: 3 })).toMatchObject({
      ok: false,
    });
  });
});

describe('get_category_total', () => {
  it('answers with decimal amounts, one per currency, and echoes the question', async () => {
    expect(await setup(data).run('get_category_total', { category: 'Car & Transportation', year: 2026, month: 3 })).toEqual({
      ok: true,
      result: {
        category: 'Car & Transportation',
        year: 2026,
        month: 3,
        totals: [
          { currency: 'ILS', amount: '349.50' },
          { currency: 'USD', amount: '10.00' },
        ],
      },
    });
  });

  it('returns an empty list for a category the person does not have', async () => {
    const outcome = await setup(data).run('get_category_total', { category: 'Pets', year: 2026, month: 3 });

    expect(outcome).toEqual({ ok: true, result: { category: 'Pets', year: 2026, month: 3, totals: [] } });
  });

  it('treats a missing category as all categories', async () => {
    const outcome = await setup(data).run('get_category_total', { year: 2026, month: 3 });

    expect(outcome.ok && (outcome.result as { totals: unknown[] }).totals).toHaveLength(2);
  });

  it('rejects an invalid month, a missing year, text for a number, and unknown fields', async () => {
    const registry = setup(data);

    expect(await registry.run('get_category_total', { category: 'x', year: 2026, month: 13 })).toMatchObject({
      ok: false,
      error: expect.stringContaining('"month" must be between 1 and 12'),
    });
    expect(await registry.run('get_category_total', { month: 3 })).toMatchObject({ ok: false });
    expect(await registry.run('get_category_total', { year: '2026', month: 3 })).toMatchObject({ ok: false });
    expect(await registry.run('get_category_total', { year: 2026, month: 3, userId: 'someone' })).toMatchObject({ ok: false });
  });

  it('does not take a user id, so it can only ever read the signed-in person', () => {
    for (const definition of setup(data).definitions()) {
      expect(Object.keys(definition.parameters.properties).join(' ')).not.toMatch(/user|uid|account|owner/i);
    }
  });
});

describe('get_month_summary', () => {
  it('lists category rows largest first, with decimal amounts and counts', async () => {
    expect(await setup(data).run('get_month_summary', { year: 2026, month: 3 })).toEqual({
      ok: true,
      result: {
        year: 2026,
        month: 3,
        rows: [
          { category: 'Car & Transportation', currency: 'ILS', amount: '349.50', count: 2 },
          { category: 'Groceries', currency: 'ILS', amount: '40.00', count: 1 },
          { category: 'Car & Transportation', currency: 'USD', amount: '10.00', count: 1 },
        ],
      },
    });
  });

  it('returns an empty list for an empty month', async () => {
    expect(await setup(data).run('get_month_summary', { year: 2026, month: 7 })).toEqual({
      ok: true,
      result: { year: 2026, month: 7, rows: [] },
    });
  });

  it('rejects invalid arguments', async () => {
    expect(await setup(data).run('get_month_summary', { year: 2026 })).toMatchObject({ ok: false });
    expect(await setup(data).run('get_month_summary', { year: 2026, month: 0 })).toMatchObject({ ok: false });
  });
});

describe('get_spending_history', () => {
  type Months = { months: { year: number; month: number; rows: unknown[] }[] };
  const result = async (args: unknown) => {
    const outcome = await setup(data).run('get_spending_history', args);
    if (!outcome.ok) throw new Error(outcome.error);
    return outcome.result as unknown as Months;
  };

  it('defaults to the last 3 months ending this month, oldest first', async () => {
    expect((await result({})).months.map((month) => [month.year, month.month])).toEqual([
      [2026, 1],
      [2026, 2],
      [2026, 3],
    ]);
  });

  it('crosses the year boundary and keeps empty months', async () => {
    const { months } = await result({ months: 4, endYear: 2026, endMonth: 2 });

    expect(months.map((month) => [month.year, month.month])).toEqual([
      [2025, 11],
      [2025, 12],
      [2026, 1],
      [2026, 2],
    ]);
    expect(months[0].rows).toEqual([]);
    expect(months[1].rows).toHaveLength(1);
  });

  it('caps a months value above 12 at 12', async () => {
    expect((await result({ months: 99 })).months).toHaveLength(12);
  });

  it('sends category totals only: no notes and no single expenses', async () => {
    const text = JSON.stringify(await result({ months: 12 }));

    expect(text).not.toContain('private note');
    expect(text).not.toContain('gas station');
    expect(text).not.toContain('"id"');
    expect(text).not.toContain('spentOn');
  });

  it('rejects a bad months value and only one of endYear and endMonth', async () => {
    const registry = setup(data);

    expect(await registry.run('get_spending_history', { months: 0 })).toMatchObject({ ok: false });
    expect(await registry.run('get_spending_history', { months: 2.5 })).toMatchObject({ ok: false });
    expect(await registry.run('get_spending_history', { endYear: 2026 })).toMatchObject({
      ok: false,
      error: expect.stringContaining('both endYear and endMonth'),
    });
  });
});
