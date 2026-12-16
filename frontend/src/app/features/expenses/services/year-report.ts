import { Expense } from '../models/expense';

export interface MonthSpending {
  /** 1 to 12. */
  month: number;
  amountMinor: number;
  count: number;
}

export interface CategorySpending {
  category: string;
  amountMinor: number;
  /** A number from 0 to 1: this category's part of the year's spending. */
  share: number;
}

export interface CategoryMonths {
  category: string;
  /** Always 12 amounts, January to December. */
  months: number[];
  totalMinor: number;
}

export interface YearReport {
  year: number;
  /** Every currency used this year. Amounts in different currencies are never added together. */
  currencies: string[];
  /** The currency all the numbers below are in. Empty when there are no expenses. */
  currency: string;
  /** Always 12 entries, January to December. */
  months: MonthSpending[];
  totalMinor: number;
  count: number;
  /** The average over the months that have spending, not over all 12. */
  averageMinor: number;
  /** Total divided by the days of the year that have passed. 0 for a year that has not started. */
  perDayMinor: number;
  peakMonth: MonthSpending | null;
  /** The month with the least spending, only when at least two months have spending. */
  quietestMonth: MonthSpending | null;
  /** Biggest first. */
  categories: CategorySpending[];
  /** Every category with its spending in each month, biggest first. */
  categoryMonths: CategoryMonths[];
  /** The biggest single expenses, biggest first. */
  largest: Expense[];
}

export interface YearComparison {
  previousYear: number;
  previousTotalMinor: number;
  /** Positive when more was spent than in the previous year. */
  changeMinor: number;
  /** For example 0.12 for 12 percent more. */
  changeRatio: number;
  /** The previous year's amount for each month, January to December. */
  previousMonths: number[];
}

const largestCount = 5;

/**
 * Builds the numbers behind the year report from a list of expenses.
 * Expenses from other years are ignored, so the whole list can be passed in.
 */
export function buildYearReport(
  expenses: Expense[],
  year: number,
  preferredCurrency?: string,
  today: Date = new Date(),
): YearReport {
  const prefix = `${String(year).padStart(4, '0')}-`;
  const inYear = expenses.filter((expense) => expense.spentOn.startsWith(prefix));
  const currencies = [...new Set(inYear.map((expense) => expense.currency))].sort();
  const currency =
    preferredCurrency && currencies.includes(preferredCurrency)
      ? preferredCurrency
      : currencyWithMostExpenses(inYear);

  const chosen = inYear.filter((expense) => expense.currency === currency);
  const months: MonthSpending[] = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    amountMinor: 0,
    count: 0,
  }));
  const byCategory = new Map<string, number[]>();

  for (const expense of chosen) {
    const index = Number(expense.spentOn.slice(5, 7)) - 1;
    const month = months[index];
    if (!month) {
      continue;
    }

    month.amountMinor += expense.amountMinor;
    month.count += 1;

    const row = byCategory.get(expense.category) ?? new Array<number>(12).fill(0);
    row[index] += expense.amountMinor;
    byCategory.set(expense.category, row);
  }

  const totalMinor = months.reduce((sum, month) => sum + month.amountMinor, 0);
  const activeMonths = months.filter((month) => month.count > 0);
  const peak = activeMonths.reduce<MonthSpending | null>(
    (best, month) => (best === null || month.amountMinor > best.amountMinor ? month : best),
    null,
  );
  const quietest = activeMonths.reduce<MonthSpending | null>(
    (best, month) => (best === null || month.amountMinor < best.amountMinor ? month : best),
    null,
  );
  const covered = daysCovered(year, today);

  const categoryMonths = [...byCategory.entries()]
    .map(([category, row]) => ({
      category,
      months: row,
      totalMinor: row.reduce((sum, amount) => sum + amount, 0),
    }))
    .sort(
      (left, right) =>
        right.totalMinor - left.totalMinor || left.category.localeCompare(right.category),
    );

  return {
    year,
    currencies,
    currency,
    months,
    totalMinor,
    count: chosen.length,
    averageMinor: activeMonths.length === 0 ? 0 : Math.round(totalMinor / activeMonths.length),
    perDayMinor: covered === 0 ? 0 : Math.round(totalMinor / covered),
    peakMonth: peak,
    quietestMonth: activeMonths.length >= 2 ? quietest : null,
    categories: categoryMonths.map((row) => ({
      category: row.category,
      amountMinor: row.totalMinor,
      share: totalMinor === 0 ? 0 : row.totalMinor / totalMinor,
    })),
    categoryMonths,
    largest: [...chosen]
      .sort(
        (left, right) =>
          right.amountMinor - left.amountMinor || right.spentOn.localeCompare(left.spentOn),
      )
      .slice(0, largestCount),
  };
}

/**
 * Compares a year with the one before it. Returns null when there is nothing fair to compare:
 * the earlier year has no spending, or it has none in the same currency.
 */
export function compareYears(current: YearReport, previous: YearReport): YearComparison | null {
  if (
    previous.totalMinor === 0 ||
    current.currency === '' ||
    previous.currency !== current.currency
  ) {
    return null;
  }

  const changeMinor = current.totalMinor - previous.totalMinor;

  return {
    previousYear: previous.year,
    previousTotalMinor: previous.totalMinor,
    changeMinor,
    changeRatio: changeMinor / previous.totalMinor,
    previousMonths: previous.months.map((month) => month.amountMinor),
  };
}

/**
 * Keeps the biggest categories and groups the rest, so a chart stays readable
 * when a person has used many categories.
 */
export function topCategories(
  categories: CategorySpending[],
  keep: number,
  otherLabel = 'Everything else',
): CategorySpending[] {
  if (categories.length <= keep) {
    return categories;
  }

  const rest = categories.slice(keep);
  const restMinor = rest.reduce((sum, category) => sum + category.amountMinor, 0);
  const restShare = rest.reduce((sum, category) => sum + category.share, 0);

  return [
    ...categories.slice(0, keep),
    { category: otherLabel, amountMinor: restMinor, share: restShare },
  ];
}

/** A round number at or above the biggest bar, so the chart gridlines land on tidy values. */
export function niceCeiling(maxMinor: number): number {
  if (maxMinor <= 0) {
    return 100;
  }

  const magnitude = 10 ** Math.floor(Math.log10(maxMinor));
  const steps = [1, 2, 2.5, 5, 10];
  const step = steps.find((candidate) => candidate * magnitude >= maxMinor) ?? 10;

  return step * magnitude;
}

function daysCovered(year: number, today: Date): number {
  const current = today.getFullYear();

  if (year > current) {
    return 0;
  }

  if (year < current) {
    return isLeapYear(year) ? 366 : 365;
  }

  const start = Date.UTC(year, 0, 1);
  const now = Date.UTC(year, today.getMonth(), today.getDate());
  return Math.round((now - start) / 86_400_000) + 1;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function currencyWithMostExpenses(expenses: Expense[]): string {
  const counts = new Map<string, number>();
  for (const expense of expenses) {
    counts.set(expense.currency, (counts.get(expense.currency) ?? 0) + 1);
  }

  const ranked = [...counts.entries()].sort(
    ([leftCurrency, leftCount], [rightCurrency, rightCount]) =>
      rightCount - leftCount || leftCurrency.localeCompare(rightCurrency),
  );

  return ranked[0]?.[0] ?? '';
}
