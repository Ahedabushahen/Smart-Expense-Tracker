import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { FirebaseError } from 'firebase/app';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { AuthSession } from '../../core/auth-session';
import { auth } from '../../core/firebase';

@Component({
  selector: 'app-sign-in-page',
  templateUrl: './sign-in-page.html',
  styleUrl: './sign-in-page.css',
})
export class SignInPage {
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);

  protected readonly currentUser = this.session.user;
  protected readonly error = signal<string | null>(null);
  protected readonly signingIn = signal(false);

  constructor() {
    effect(() => {
      if (this.session.user()) {
        untracked(() => {
          void this.router.navigateByUrl('/');
        });
      }
    });
  }

  protected async signInWithGoogle(): Promise<void> {
    this.error.set(null);
    this.signingIn.set(true);

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      await signInWithPopup(auth, provider);
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(this.toSignInMessage(error));
    } finally {
      this.signingIn.set(false);
    }
  }

  protected async signOut(): Promise<void> {
    this.error.set(null);
    await this.session.signOut();
  }

  private toSignInMessage(error: unknown): string {
    if (error instanceof FirebaseError) {
      if (error.code === 'auth/popup-blocked') {
        return 'Your browser blocked the Google window. Open this app in Chrome, allow popups for localhost, then try again.';
      }
      if (error.code === 'auth/popup-closed-by-user') {
        return 'The Google window was closed before sign-in finished. Please try again.';
      }
      return error.message;
    }

    return error instanceof Error ? error.message : 'Sign-in failed.';
  }
}
