import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import { AuthSession } from '../../core/auth-session';
import { auth } from '../../core/firebase';
import { toAuthErrorMessage } from './auth-errors';
import { Brand } from '../../shared/brand';

@Component({
  selector: 'app-sign-in-page',
  imports: [Brand, RouterLink],
  templateUrl: './sign-in-page.html',
  styleUrl: './sign-in-page.css',
})
export class SignInPage {
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    effect(() => {
      if (this.session.user()) {
        untracked(() => {
          void this.router.navigateByUrl('/');
        });
      }
    });
  }

  protected async signInWithEmail(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);

    const email = this.email().trim();
    const password = this.password();

    if (email === '') {
      this.error.set('Email is required.');
      return;
    }

    if (password === '') {
      this.error.set('Password is required.');
      return;
    }

    this.busy.set(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(toAuthErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async signInWithGoogle(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      await signInWithPopup(auth, provider);
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(toAuthErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
