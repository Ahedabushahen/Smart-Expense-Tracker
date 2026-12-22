import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  updateDoc,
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
        place: typeof data.place === 'string' ? data.place : '',
        note: data.note,
        spentOn: data.spentOn,
      };
    });
  }

  async add(expense: Expense): Promise<Expense> {
    const reference = this.reference(expense.id);

    await setDoc(reference, toFields(expense));
    return expense;
  }

  async update(expense: Expense): Promise<Expense> {
    // updateDoc fails when the expense does not exist, so an edit can never create a new one.
    await updateDoc(this.reference(expense.id), { ...toFields(expense) });
    return expense;
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(this.reference(id));
  }

  private reference(id: string) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
      throw new Error('That expense id is not valid.');
    }

    return doc(this.db, 'users', this.requireUid(), 'expenses', id);
  }

  private requireUid(): string {
    const uid = this.session.userId();
    if (!uid) {
      throw new Error('You must be signed in to manage expenses.');
    }
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
      throw new Error('That account id is not valid.');
    }
    return uid;
  }
}

function toFields(expense: Expense): ExpenseFields {
  return {
    amountMinor: expense.amountMinor,
    currency: expense.currency,
    category: expense.category,
    place: expense.place,
    note: expense.note,
    spentOn: expense.spentOn,
  };
}
