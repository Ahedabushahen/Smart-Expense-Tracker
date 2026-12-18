import { Expense } from '../../../expenses/models/expense';

export interface CurrencyTotalRow {
  currency: string;
  amountMinor: number;
  count: number;
}

export interface CategoryBreakdownRow {
  currency: string;
  category: string;
  amountMinor: number;
  count: number;
}

/** The numbers behind one month's Excel file and PDF, so both always agree. */
export interface MonthReport {
  year: number;
  month: number;
  /** For example "March 2026". */
  title: string;
  /** Oldest first. */
  rows: Expense[];
  /** One row per currency. Amounts in different currencies are never added together. */
  totals: CurrencyTotalRow[];
  /** One row per currency and category, largest first within a currency. */
  categories: CategoryBreakdownRow[];
}

/** "March 2026". English on purpose, so the files read the same on every computer. */
export function monthTitle(year: number, month: number): string {
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** A safe file name for a month, for example "expenses-2026-03.xlsx". */
export function monthFileName(year: number, month: number, extension: 'xlsx' | 'pdf'): string {
  return `expenses-${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}.${extension}`;
}

/** Builds the report from the expenses of one month. The caller passes only that month's expenses. */
export function buildMonthReport(year: number, month: number, expenses: Expense[]): MonthReport {
  const rows = [...expenses].sort(
    (left, right) => left.spentOn.localeCompare(right.spentOn) || left.id.localeCompare(right.id),
  );

  const totals = new Map<string, CurrencyTotalRow>();
  const categories = new Map<string, CategoryBreakdownRow>();

  for (const expense of rows) {
    const total = totals.get(expense.currency) ?? { currency: expense.currency, amountMinor: 0, count: 0 };
    total.amountMinor += expense.amountMinor;
    total.count += 1;
    totals.set(expense.currency, total);

    const key = `${expense.currency}\u0000${expense.category}`;
    const row = categories.get(key) ?? {
      currency: expense.currency,
      category: expense.category,
      amountMinor: 0,
      count: 0,
    };
    row.amountMinor += expense.amountMinor;
    row.count += 1;
    categories.set(key, row);
  }

  return {
    year,
    month,
    title: monthTitle(year, month),
    rows,
    totals: [...totals.values()].sort((left, right) => left.currency.localeCompare(right.currency)),
    categories: [...categories.values()].sort(
      (left, right) =>
        left.currency.localeCompare(right.currency) ||
        right.amountMinor - left.amountMinor ||
        left.category.localeCompare(right.category),
    ),
  };
}
