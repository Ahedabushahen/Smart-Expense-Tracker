import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import { AuthSession } from '../../../core/auth-session';
import { firestore } from '../../../core/firebase';
import { TermsAcceptance, TermsAcceptanceRepository } from './terms-acceptance-repository';

/** Stores the acceptance in `users/{uid}/legal/terms`, which only that person can read or write. */
export class FirestoreTermsAcceptanceRepository implements TermsAcceptanceRepository {
  constructor(
    private readonly session: AuthSession,
    private readonly db: Firestore = firestore,
  ) {}

  async get(): Promise<TermsAcceptance | null> {
    const snapshot = await getDoc(this.reference());
    if (!snapshot.exists()) {
      return null;
    }

    const data = snapshot.data() as Partial<TermsAcceptance>;
    return typeof data.version === 'string' && typeof data.acceptedAt === 'string'
      ? { version: data.version, acceptedAt: data.acceptedAt }
      : null;
  }

  async save(acceptance: TermsAcceptance): Promise<void> {
    await setDoc(this.reference(), {
      version: acceptance.version,
      acceptedAt: acceptance.acceptedAt,
    });
  }

  private reference() {
    const uid = this.session.userId();
    if (!uid) {
      throw new Error('You must be signed in to accept the terms.');
    }

    return doc(this.db, 'users', uid, 'legal', 'terms');
  }
}
