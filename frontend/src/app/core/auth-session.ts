import { Injectable, signal } from '@angular/core';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { auth, authRedirectReady } from './firebase';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  readonly user = signal<User | null>(null);
  readonly ready = signal(false);

  private readonly readyPromise: Promise<void> = this.initialize();

  whenReady(): Promise<void> {
    return this.readyPromise;
  }

  /** True when Firebase already has a user, even if the page has not redrawn yet. */
  isSignedIn(): boolean {
    this.syncFromAuth();
    return this.user() !== null;
  }

  userId(): string | null {
    return this.user()?.uid ?? auth.currentUser?.uid ?? null;
  }

  /** Copies the Firebase user into the page immediately after sign-in. */
  syncFromAuth(): void {
    const current = auth.currentUser;
    if (this.user()?.uid !== current?.uid) {
      this.user.set(current);
    }
  }

  signOut(): Promise<void> {
    return signOut(auth);
  }

  private async initialize(): Promise<void> {
    await authRedirectReady;

    await new Promise<void>((resolve) => {
      onAuthStateChanged(auth, (user) => {
        this.user.set(user);
        if (!this.ready()) {
          this.ready.set(true);
          resolve();
        }
      });
    });
  }
}
