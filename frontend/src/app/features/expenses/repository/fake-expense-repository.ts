import { Expense } from '../models/expense';
import { ExpenseRepository } from './expense-repository';

const sampleExpenses: Expense[] = [
  {
    id: 'exp-1',
    amountMinor: 1250,
    currency: 'ILS',
    category: 'Food',
    note: '',
    spentOn: '2026-03-05',
  },
  {
    id: 'exp-2',
    amountMinor: 800,
    currency: 'ILS',
    category: 'Transport',
    note: '',
    spentOn: '2026-03-12',
  },
  {
    id: 'exp-3',
    amountMinor: 500,
    currency: 'USD',
    category: 'Food',
    note: '',
    spentOn: '2026-03-20',
  },
  {
    id: 'exp-4',
    amountMinor: 2000,
    currency: 'ILS',
    category: 'Rent',
    note: '',
    spentOn: '2026-04-01',
  },
  {
    id: 'exp-5',
    amountMinor: 750,
    currency: 'ILS',
    category: 'Transport',
    note: '',
    spentOn: '2026-04-09',
  },
  {
    id: 'exp-6',
    amountMinor: 300,
    currency: 'USD',
    category: 'Food',
    note: '',
    spentOn: '2026-04-18',
  },
];

export class FakeExpenseRepository implements ExpenseRepository {
  private readonly expenses: Expense[] = [...sampleExpenses];

  list(): Promise<Expense[]> {
    return Promise.resolve([...this.expenses]);
  }

  add(expense: Expense): Promise<Expense> {
    this.expenses.push(expense);
    return Promise.resolve(expense);
  }
}
