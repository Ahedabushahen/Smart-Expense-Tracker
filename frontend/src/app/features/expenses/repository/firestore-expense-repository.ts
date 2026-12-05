import {
  collection,
  doc,
  getDocs,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import { AuthSession } from '../../../core/auth-session';
import { firestore } from '../../../core/firebase';
import { Expense } from '../models/expense';
import { ExpenseRepository } from './expense-repository';

type ExpenseFields = Omit<Expense, 'id'>;

export class FirestoreExpenseRepository implements ExpenseRepository {
  constructor(
    private readonly session: AuthSession,
    private readonly db: Firestore = firestore,
  ) {}

  async list(): Promise<Expense[]> {
    const uid = this.requireUid();
    const snapshot = await getDocs(collection(this.db, 'users', uid, 'expenses'));

    return snapshot.docs.map((document) => {
      const data = document.data() as ExpenseFields;
      return {
        id: document.id,
        amountMinor: data.amountMinor,
        currency: data.currency,
        category: data.category,
        note: data.note,
        spentOn: data.spentOn,
      };
    });
  }

  async add(expense: Expense): Promise<Expense> {
    const uid = this.requireUid();
    const reference = doc(this.db, 'users', uid, 'expenses', expense.id);
    const fields: ExpenseFields = {
      amountMinor: expense.amountMinor,
      currency: expense.currency,
      category: expense.category,
      note: expense.note,
      spentOn: expense.spentOn,
    };

    await setDoc(reference, fields);
    return expense;
  }

  private requireUid(): string {
    const uid = this.session.userId();
    if (!uid) {
      throw new Error('You must be signed in to manage expenses.');
    }
    return uid;
  }
}
