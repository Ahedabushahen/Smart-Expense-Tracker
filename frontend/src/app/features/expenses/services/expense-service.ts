import { Expense } from '../models/expense';
import { ExpenseRepository } from '../repository/expense-repository';

export interface CurrencyTotal {
  currency: string;
  amountMinor: number;
}

export class ExpenseService {
  constructor(private readonly repository: ExpenseRepository) {}

  add(expense: Expense): Promise<Expense> {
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
    const expenses = await this.expensesForMonth(year, month);
    const totals = new Map<string, number>();

    for (const expense of expenses) {
      totals.set(expense.currency, (totals.get(expense.currency) ?? 0) + expense.amountMinor);
    }

    return [...totals.entries()]
      .map(([currency, amountMinor]) => ({ currency, amountMinor }))
      .sort((left, right) => left.currency.localeCompare(right.currency));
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
    }

    if (expense.currency.trim() === '') {
      errors.push('Currency is required.');
    }

    if (expense.category.trim() === '') {
      errors.push('Category is required.');
    }

    if (!isRealDate(expense.spentOn)) {
      errors.push('Spent on must be a real date in YYYY-MM-DD form.');
    }

    return errors;
  }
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
