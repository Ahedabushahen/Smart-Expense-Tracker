import { Expense } from '../models/expense';

export interface ExpenseRepository {
  list(): Promise<Expense[]>;
  add(expense: Expense): Promise<Expense>;
}
