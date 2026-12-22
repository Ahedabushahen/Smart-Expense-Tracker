import { Expense } from '../models/expense';
import { ExpenseRepository } from '../repository/expense-repository';

export interface CurrencyTotal {
  currency: string;
  amountMinor: number;
}

/** One category in one currency for a month, with how many expenses made it up. */
export interface CategorySummaryRow {
  category: string;
  currency: string;
  amountMinor: number;
  count: number;
}

export interface MonthHistory {
  year: number;
  month: number;
  rows: CategorySummaryRow[];
}

/** The most months the history can cover in one call. */
export const maxHistoryMonths = 12;

export class ExpenseService {
  constructor(private readonly repository: ExpenseRepository) {}

  async add(expense: Expense): Promise<Expense> {
    const errors = this.validate(expense);
    if (errors.length > 0) {
      throw new Error(errors[0]);
    }

    return this.repository.add(expense);
  }

  /** Saves changes to an existing expense. Invalid data is rejected before it reaches the repository. */
  async update(expense: Expense): Promise<Expense> {
    if (expense.id.trim() === '') {
      throw new Error('Only a saved expense can be edited.');
    }

    const errors = this.validate(expense);
    if (errors.length > 0) {
      throw new Error(errors[0]);
    }

    return this.repository.update(expense);
  }

  async remove(id: string): Promise<void> {
    if (id.trim() === '') {
      throw new Error('Only a saved expense can be deleted.');
    }

    await this.repository.remove(id);
  }

  async totalsForMonth(year: number, month: number): Promise<CurrencyTotal[]> {
    return totalsByCurrency(await this.expensesForMonth(year, month));
  }

  /**
   * Totals one category for one month, one row per currency (currencies are never added together).
   * Capital letters do not matter. An empty category means every category, like `totalsForMonth`.
   */
  async totalsForCategory(year: number, month: number, category: string): Promise<CurrencyTotal[]> {
    const wanted = category.trim().toLowerCase();
    if (wanted === '') {
      return this.totalsForMonth(year, month);
    }

    const expenses = (await this.expensesForMonth(year, month)).filter(
      (expense) => expense.category.trim().toLowerCase() === wanted,
    );

    return totalsByCurrency(expenses);
  }

  /** Where one month's money went: one row per category and currency, largest first within a currency. */
  async summaryForMonth(year: number, month: number): Promise<CategorySummaryRow[]> {
    return summarize(await this.expensesForMonth(year, month));
  }

  /**
   * The summaries of the `count` months that end at the given month, oldest first.
   * Months with no expenses are still listed, with empty rows. `count` is capped at 12.
   */
  async historyForMonths(endYear: number, endMonth: number, count: number): Promise<MonthHistory[]> {
    if (
      !Number.isInteger(endYear) ||
      !Number.isInteger(endMonth) ||
      endMonth < 1 ||
      endMonth > 12 ||
      !Number.isFinite(count) ||
      count < 1
    ) {
      return [];
    }

    const months = Math.min(Math.floor(count), maxHistoryMonths);
    const expenses = await this.repository.list();
    const history: MonthHistory[] = [];

    for (let back = months - 1; back >= 0; back--) {
      const index = endYear * 12 + (endMonth - 1) - back;
      const year = Math.floor(index / 12);
      const month = (index % 12) + 1;
      const key = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;

      history.push({
        year,
        month,
        rows: summarize(expenses.filter((expense) => expense.spentOn.slice(0, 7) === key)),
      });
    }

    return history;
  }

  /** The distinct categories the person has used, sorted. "Food" and "food" count as one. */
  async categoriesUsed(): Promise<string[]> {
    const expenses = await this.repository.list();
    const seen = new Map<string, string>();

    for (const expense of expenses) {
      const name = expense.category.trim();
      if (name !== '' && !seen.has(name.toLowerCase())) {
        seen.set(name.toLowerCase(), name);
      }
    }

    return [...seen.values()].sort((left, right) => left.localeCompare(right));
  }

  /** The distinct shop names the person has used, sorted. Empty place is skipped. */
  async placesUsed(): Promise<string[]> {
    const expenses = await this.repository.list();
    const seen = new Map<string, string>();

    for (const expense of expenses) {
      const name = expense.place.trim();
      if (name !== '' && !seen.has(normalizePlace(name))) {
        seen.set(normalizePlace(name), name);
      }
    }

    return [...seen.values()].sort((left, right) => left.localeCompare(right, undefined, { sensitivity: 'base' }));
  }

  /**
   * Expenses at one shop in one month. The place can be a short part of the saved name
   * (for example "מנטה" matches "דלק מנטה …"), so chat questions still find the right rows.
   */
  async expensesForPlace(year: number, month: number, place: string): Promise<Expense[]> {
    const wanted = normalizePlace(place);
    if (wanted === '') {
      return [];
    }

    return (await this.expensesForMonth(year, month))
      .filter((expense) => placeMatches(expense.place, wanted) || placeMatches(expense.note, wanted))
      .sort((left, right) => left.spentOn.localeCompare(right.spentOn) || left.id.localeCompare(right.id));
  }

  /** Totals for one shop in one month, one row per currency. */
  async totalsForPlace(year: number, month: number, place: string): Promise<CurrencyTotal[]> {
    return totalsByCurrency(await this.expensesForPlace(year, month, place));
  }

  /** One saved expense, or null when there is none with this id. */
  async findById(id: string): Promise<Expense | null> {
    const expenses = await this.repository.list();
    return expenses.find((expense) => expense.id === id) ?? null;
  }

  async expensesForMonth(year: number, month: number): Promise<Expense[]> {
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      return [];
    }

    const expenses = await this.repository.list();
    const monthKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
    return expenses.filter((expense) => expense.spentOn.slice(0, 7) === monthKey);
  }

  async expensesForYear(year: number): Promise<Expense[]> {
    if (!Number.isInteger(year)) {
      return [];
    }

    const expenses = await this.repository.list();
    const prefix = `${String(year).padStart(4, '0')}-`;
    return expenses.filter((expense) => expense.spentOn.startsWith(prefix));
  }

  /** Every year that has at least one expense, newest first. */
  async yearsWithExpenses(): Promise<number[]> {
    const expenses = await this.repository.list();
    const years = new Set<number>();

    for (const expense of expenses) {
      const year = Number(expense.spentOn.slice(0, 4));
      if (Number.isInteger(year)) {
        years.add(year);
      }
    }

    return [...years].sort((left, right) => right - left);
  }

  validate(expense: Expense): string[] {
    const errors: string[] = [];

    if (!Number.isInteger(expense.amountMinor) || expense.amountMinor <= 0) {
      errors.push('Amount must be a positive whole number of minor units.');
    } else if (expense.amountMinor > 100_000_000) {
      errors.push('Amount is too large.');
    }

    if (expense.currency !== 'ILS' && expense.currency !== 'USD') {
      errors.push('Currency must be ILS or USD.');
    }

    if (expense.category.trim() === '') {
      errors.push('Category is required.');
    } else if (expense.category.trim().length > 80) {
      errors.push('Category is too long.');
    }

    if (expense.place.length > 80) {
      errors.push('Place is too long.');
    }

    if (expense.note.length > 500) {
      errors.push('Note is too long.');
    }

    if (!isRealDate(expense.spentOn)) {
      errors.push('Spent on must be a real date in YYYY-MM-DD form.');
    }

    return errors;
  }
}

function totalsByCurrency(expenses: Expense[]): CurrencyTotal[] {
  const totals = new Map<string, number>();

  for (const expense of expenses) {
    totals.set(expense.currency, (totals.get(expense.currency) ?? 0) + expense.amountMinor);
  }

  return [...totals.entries()]
    .map(([currency, amountMinor]) => ({ currency, amountMinor }))
    .sort((left, right) => left.currency.localeCompare(right.currency));
}

function summarize(expenses: Expense[]): CategorySummaryRow[] {
  const rows = new Map<string, CategorySummaryRow>();

  for (const expense of expenses) {
    // "Food" and "food" are the same category. The first spelling seen is the one shown.
    const key = `${expense.currency}\u0000${expense.category.trim().toLowerCase()}`;
    const row = rows.get(key) ?? {
      category: expense.category.trim(),
      currency: expense.currency,
      amountMinor: 0,
      count: 0,
    };

    row.amountMinor += expense.amountMinor;
    row.count += 1;
    rows.set(key, row);
  }

  return [...rows.values()].sort(
    (left, right) =>
      left.currency.localeCompare(right.currency) ||
      right.amountMinor - left.amountMinor ||
      left.category.localeCompare(right.category),
  );
}

function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Lowercase and collapse spaces so Hebrew and English place names compare fairly. */
function normalizePlace(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** True when the saved place and the asked place are the same, or one contains the other. */
function placeMatches(expensePlace: string, wantedNormalized: string): boolean {
  const saved = normalizePlace(expensePlace);
  if (saved === '' || wantedNormalized === '') {
    return false;
  }

  return saved === wantedNormalized || saved.includes(wantedNormalized) || wantedNormalized.includes(saved);
}
