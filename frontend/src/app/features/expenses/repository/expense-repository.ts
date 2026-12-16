import { Expense } from '../models/expense';

export interface ExpenseRepository {
  list(): Promise<Expense[]>;
  add(expense: Expense): Promise<Expense>;
  /** Replaces the saved expense that has the same id. Rejects when it does not exist. */
  update(expense: Expense): Promise<Expense>;
  /** Deletes the expense with this id. Deleting one that is already gone is not an error. */
  remove(id: string): Promise<void>;
}
