import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { AuthSession } from '../../core/auth-session';
import { auth } from '../../core/firebase';
import { toAuthErrorMessage } from './auth-errors';
import { Brand } from '../../shared/brand';

@Component({
  selector: 'app-sign-up-page',
  imports: [Brand, RouterLink],
  templateUrl: './sign-up-page.html',
  styleUrl: './sign-up-page.css',
})
export class SignUpPage {
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);

  protected readonly fullName = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly confirmPassword = signal('');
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

  protected async createAccount(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);

    const fullName = this.fullName().trim();
    const email = this.email().trim();
    const password = this.password();
    const confirmPassword = this.confirmPassword();

    if (fullName === '') {
      this.error.set('Full name is required.');
      return;
    }

    if (email === '') {
      this.error.set('Email is required.');
      return;
    }

    if (password.length < 6) {
      this.error.set('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      this.error.set('Passwords do not match.');
      return;
    }

    this.busy.set(true);
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(credential.user, { displayName: fullName });
      this.session.syncFromAuth();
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
