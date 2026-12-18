import { Expense } from '../models/expense';
import { ExpenseRepository } from './expense-repository';

const sampleExpenses: Expense[] = [
  {
    id: 'exp-1',
    amountMinor: 1250,
    currency: 'ILS',
    category: 'Food',
    place: '',
    note: '',
    spentOn: '2026-03-05',
  },
  {
    id: 'exp-2',
    amountMinor: 800,
    currency: 'ILS',
    category: 'Transport',
    place: '',
    note: '',
    spentOn: '2026-03-12',
  },
  {
    id: 'exp-3',
    amountMinor: 500,
    currency: 'USD',
    category: 'Food',
    place: '',
    note: '',
    spentOn: '2026-03-20',
  },
  {
    id: 'exp-4',
    amountMinor: 2000,
    currency: 'ILS',
    category: 'Rent',
    place: '',
    note: '',
    spentOn: '2026-04-01',
  },
  {
    id: 'exp-5',
    amountMinor: 750,
    currency: 'ILS',
    category: 'Transport',
    place: '',
    note: '',
    spentOn: '2026-04-09',
  },
  {
    id: 'exp-6',
    amountMinor: 300,
    currency: 'USD',
    category: 'Food',
    place: '',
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

  update(expense: Expense): Promise<Expense> {
    const index = this.expenses.findIndex((saved) => saved.id === expense.id);
    if (index === -1) {
      return Promise.reject(new Error('That expense no longer exists.'));
    }

    this.expenses[index] = expense;
    return Promise.resolve(expense);
  }

  remove(id: string): Promise<void> {
    const index = this.expenses.findIndex((saved) => saved.id === id);
    if (index !== -1) {
      this.expenses.splice(index, 1);
    }

    return Promise.resolve();
  }
}
