import { Expense } from '../models/expense';
import { buildYearReport, compareYears, niceCeiling, topCategories } from './year-report';

function expense(
  id: string,
  spentOn: string,
  amountMinor: number,
  category = 'Groceries',
  currency = 'ILS',
): Expense {
  return { id, spentOn, amountMinor, category, currency, place: '', note: '' };
}

describe('buildYearReport', () => {
  const expenses = [
    expense('1', '2026-01-10', 1000),
    expense('2', '2026-01-20', 500, 'Travel'),
    expense('3', '2026-03-05', 4000, 'Housing'),
    expense('4', '2025-03-05', 9999),
    expense('5', '2026-03-06', 300, 'Groceries', 'USD'),
  ];

  it('always returns twelve months with the spending in the right ones', () => {
    const report = buildYearReport(expenses, 2026);

    expect(report.months.map((month) => month.month)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(report.months[0]).toEqual({ month: 1, amountMinor: 1500, count: 2 });
    expect(report.months[1]).toEqual({ month: 2, amountMinor: 0, count: 0 });
    expect(report.months[2]).toEqual({ month: 3, amountMinor: 4000, count: 1 });
  });

  it('ignores other years and other currencies', () => {
    const report = buildYearReport(expenses, 2026);

    expect(report.currency).toBe('ILS');
    expect(report.currencies).toEqual(['ILS', 'USD']);
    expect(report.totalMinor).toBe(5500);
    expect(report.count).toBe(3);
  });

  it('uses the chosen currency when the year has it', () => {
    const report = buildYearReport(expenses, 2026, 'USD');

    expect(report.currency).toBe('USD');
    expect(report.totalMinor).toBe(300);
  });

  it('falls back to the busiest currency when the chosen one is not used that year', () => {
    expect(buildYearReport(expenses, 2026, 'EUR').currency).toBe('ILS');
  });

  it('finds the peak month and averages over the months with spending', () => {
    const report = buildYearReport(expenses, 2026);

    expect(report.peakMonth).toEqual({ month: 3, amountMinor: 4000, count: 1 });
    expect(report.averageMinor).toBe(2750);
  });

  it('ranks categories with their share of the total', () => {
    const report = buildYearReport(expenses, 2026);

    expect(report.categories.map((category) => category.category)).toEqual([
      'Housing',
      'Groceries',
      'Travel',
    ]);
    expect(report.categories[0].share).toBeCloseTo(4000 / 5500);
    expect(report.categories.reduce((sum, category) => sum + category.share, 0)).toBeCloseTo(1);
  });

  it('describes a year without expenses as empty instead of failing', () => {
    const report = buildYearReport(expenses, 2024);

    expect(report.currency).toBe('');
    expect(report.currencies).toEqual([]);
    expect(report.totalMinor).toBe(0);
    expect(report.averageMinor).toBe(0);
    expect(report.peakMonth).toBeNull();
    expect(report.categories).toEqual([]);
    expect(report.months).toHaveLength(12);
  });

  it('does not count a year that only matches the start of another year', () => {
    expect(buildYearReport([expense('x', '20260-01-01', 100)], 2026).count).toBe(0);
  });
});

describe('topCategories', () => {
  const categories = [
    { category: 'A', amountMinor: 50, share: 0.5 },
    { category: 'B', amountMinor: 30, share: 0.3 },
    { category: 'C', amountMinor: 15, share: 0.15 },
    { category: 'D', amountMinor: 5, share: 0.05 },
  ];

  it('keeps short lists as they are', () => {
    expect(topCategories(categories, 4)).toEqual(categories);
  });

  it('groups the smallest categories into one', () => {
    const grouped = topCategories(categories, 2);

    expect(grouped.map((category) => category.category)).toEqual(['A', 'B', 'Everything else']);
    expect(grouped[2].amountMinor).toBe(20);
    expect(grouped[2].share).toBeCloseTo(0.2);
  });
});

describe('niceCeiling', () => {
  it('rounds up to a tidy chart maximum', () => {
    expect(niceCeiling(0)).toBe(100);
    expect(niceCeiling(4000)).toBe(5000);
    expect(niceCeiling(5000)).toBe(5000);
    expect(niceCeiling(5001)).toBe(10000);
    expect(niceCeiling(1234)).toBe(2000);
    expect(niceCeiling(2100)).toBe(2500);
  });
});

describe('year report details', () => {
  const expenses = [
    expense('1', '2026-01-10', 1000, 'Groceries'),
    expense('2', '2026-01-20', 500, 'Travel'),
    expense('3', '2026-03-05', 4000, 'Housing'),
    expense('4', '2026-03-09', 4000, 'Housing'),
    expense('5', '2026-06-01', 200, 'Groceries'),
    expense('6', '2025-03-05', 6000, 'Housing'),
    expense('7', '2025-04-05', 2000, 'Travel'),
    expense('8', '2025-04-06', 100, 'Travel', 'USD'),
  ];

  it('lists every category with its amount in each month', () => {
    const report = buildYearReport(expenses, 2026);
    const housing = report.categoryMonths.find((row) => row.category === 'Housing');

    expect(report.categoryMonths.map((row) => row.category)).toEqual([
      'Housing',
      'Groceries',
      'Travel',
    ]);
    expect(housing?.months).toEqual([0, 0, 8000, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(housing?.totalMinor).toBe(8000);
    expect(
      report.categoryMonths.find((row) => row.category === 'Groceries')?.months.slice(0, 6),
    ).toEqual([1000, 0, 0, 0, 0, 200]);
  });

  it('keeps the category rows adding up to the month totals', () => {
    const report = buildYearReport(expenses, 2026);

    for (let index = 0; index < 12; index++) {
      const fromRows = report.categoryMonths.reduce((sum, row) => sum + row.months[index], 0);
      expect(fromRows).toBe(report.months[index].amountMinor);
    }
  });

  it('finds the biggest single expenses, biggest first, at most five', () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      expense(`m${index}`, '2026-05-01', 100 * (index + 1)),
    );
    const report = buildYearReport(many, 2026);

    expect(report.largest).toHaveLength(5);
    expect(report.largest.map((item) => item.amountMinor)).toEqual([800, 700, 600, 500, 400]);
  });

  it('finds the quietest month only when there is something to compare with', () => {
    expect(buildYearReport(expenses, 2026).quietestMonth).toEqual({
      month: 6,
      amountMinor: 200,
      count: 1,
    });
    expect(buildYearReport([expense('x', '2026-02-01', 100)], 2026).quietestMonth).toBeNull();
  });

  it('works out the spending per day from the days that have passed', () => {
    const wholeYear = [expense('y', '2025-06-01', 36500)];

    expect(buildYearReport(wholeYear, 2025, undefined, new Date(2026, 5, 1)).perDayMinor).toBe(100);
    // 2026-01-10 is the 10th day of the year.
    expect(
      buildYearReport([expense('z', '2026-01-05', 1000)], 2026, undefined, new Date(2026, 0, 10))
        .perDayMinor,
    ).toBe(100);
    expect(
      buildYearReport([expense('w', '2027-01-05', 1000)], 2027, undefined, new Date(2026, 0, 10))
        .perDayMinor,
    ).toBe(0);
  });

  it('counts a leap year as 366 days', () => {
    expect(
      buildYearReport([expense('l', '2024-02-29', 36600)], 2024, undefined, new Date(2026, 0, 1))
        .perDayMinor,
    ).toBe(100);
  });

  describe('compareYears', () => {
    const today = new Date(2026, 11, 31);
    const current = buildYearReport(expenses, 2026, undefined, today);
    const previous = buildYearReport(expenses, 2025, 'ILS', today);

    it('says how much more or less was spent', () => {
      const comparison = compareYears(current, previous);

      expect(comparison?.previousYear).toBe(2025);
      expect(comparison?.previousTotalMinor).toBe(8000);
      expect(comparison?.changeMinor).toBe(1700);
      expect(comparison?.changeRatio).toBeCloseTo(1700 / 8000);
      expect(comparison?.previousMonths[2]).toBe(6000);
    });

    it('reports a decrease as a negative change', () => {
      const comparison = compareYears(previous, current);

      expect(comparison?.changeMinor).toBe(-1700);
      expect(comparison?.changeRatio).toBeLessThan(0);
    });

    it('does not compare with an empty year or a different currency', () => {
      expect(compareYears(current, buildYearReport(expenses, 2023))).toBeNull();
      expect(compareYears(current, buildYearReport(expenses, 2025, 'USD'))).toBeNull();
      expect(compareYears(buildYearReport([], 2026), previous)).toBeNull();
    });
  });
});
