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
