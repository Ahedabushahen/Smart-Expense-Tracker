import { Injectable, signal } from '@angular/core';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from './firebase';

@Injectable({ providedIn: 'root' })
export class AuthSession {
  readonly user = signal<User | null>(null);
  readonly ready = signal(false);

  private readonly readyPromise: Promise<void> = this.initialize();

  whenReady(): Promise<void> {
    return this.readyPromise;
  }

  userId(): string | null {
    return this.user()?.uid ?? null;
  }

  signOut(): Promise<void> {
    return signOut(auth);
  }

  private initialize(): Promise<void> {
    return new Promise<void>((resolve) => {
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
