import { Expense } from '../../models/expense';
import { MonthInsightService } from './month-insight-service';

function expense(partial: Partial<Expense> & Pick<Expense, 'amountMinor' | 'category'>): Expense {
  return {
    id: crypto.randomUUID(),
    currency: 'ILS',
    place: '',
    note: '',
    spentOn: '2026-03-10',
    ...partial,
  };
}

describe('MonthInsightService', () => {
  const service = new MonthInsightService();

  it('returns a clear empty insight for a month with no expenses', () => {
    const insight = service.build(2026, 3, []);

    expect(insight.year).toBe(2026);
    expect(insight.month).toBe(3);
    expect(insight.topCategory).toBe('');
    expect(insight.headline).toContain('March 2026');
    expect(insight.summary).toContain('no expenses');
    expect(insight.source).toBe('rules');
  });

  it('names the category with the highest total', () => {
    const insight = service.build(2026, 3, [
      expense({ amountMinor: 1000, category: 'Food' }),
      expense({ amountMinor: 2500, category: 'Transport' }),
      expense({ amountMinor: 700, category: 'Food' }),
    ]);

    expect(insight.topCategory).toBe('Transport');
    expect(insight.headline).toContain('Transport');
    expect(insight.summary).toContain('3 expenses');
    expect(insight.source).toBe('rules');
  });

  it('says "1 expense" for a single expense', () => {
    const insight = service.build(2026, 3, [expense({ amountMinor: 500, category: 'Food' })]);

    expect(insight.summary).toContain('1 expense ');
  });

  it('keeps currencies separate and never adds them into one number', () => {
    const insight = service.build(2026, 3, [
      expense({ amountMinor: 10000, category: 'Housing', currency: 'ILS' }),
      expense({ amountMinor: 2000, category: 'Food', currency: 'ILS' }),
      expense({ amountMinor: 9000, category: 'Travel', currency: 'USD' }),
    ]);

    expect(insight.summary).toContain('ILS');
    expect(insight.summary).toContain('USD');
    expect(insight.summary).toContain('Currencies are not added together');
    // The ILS group has more expenses, so its biggest category is used.
    expect(insight.topCategory).toBe('Housing');
    expect(insight.summary).not.toContain('1.11');
  });
});
