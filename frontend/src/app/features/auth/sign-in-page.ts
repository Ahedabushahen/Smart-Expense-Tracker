import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import {
  isEmbeddedBrowser,
  prefersRedirectSignIn,
  shouldFallBackToRedirect,
  systemBrowserName,
  systemBrowserUrl,
} from '../../core/auth-environment';
import { AuthSession } from '../../core/auth-session';
import { auth, takeAuthRedirectError } from '../../core/firebase';
import { Brand } from '../../shared/brand';
import { toAuthErrorMessage } from './auth-errors';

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
  protected readonly embeddedBrowser = isEmbeddedBrowser();
  protected readonly systemBrowserUrl = systemBrowserUrl(globalThis.location?.href ?? '');
  protected readonly systemBrowserName = systemBrowserName();

  constructor() {
    const redirectError = takeAuthRedirectError();
    if (redirectError) {
      this.error.set(toAuthErrorMessage(redirectError));
    }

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
      await this.openApp();
    } catch (error) {
      this.error.set(toAuthErrorMessage(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async signInWithGoogle(): Promise<void> {
    this.error.set(null);

    if (this.systemBrowserUrl) {
      globalThis.location.href = this.systemBrowserUrl;
      return;
    }

    this.busy.set(true);

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      if (prefersRedirectSignIn()) {
        await signInWithRedirect(auth, provider);
        return;
      }

      await signInWithPopup(auth, provider);
      await this.openApp();
    } catch (error) {
      if (shouldFallBackToRedirect(error)) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectError) {
          this.error.set(toAuthErrorMessage(redirectError));
        }
      } else {
        this.error.set(toAuthErrorMessage(error));
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  private async openApp(): Promise<void> {
    this.session.syncFromAuth();
    const opened = await this.router.navigateByUrl('/');
    if (!opened && this.session.isSignedIn()) {
      this.error.set('You are signed in, but the app could not open. Refresh the page.');
    }
  }
}
