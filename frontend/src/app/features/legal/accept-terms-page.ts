import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthSession } from '../../core/auth-session';
import { ChatMemory } from '../assistant/chat/chat-memory';
import { TermsAcceptanceService } from './services/terms-acceptance-service';
import { termsUpdatedOn } from './terms-content';
import { Brand } from '../../shared/brand';

/**
 * Shown once after signing in, and again whenever the terms change.
 * The person reads the key points, can open the full terms, and agrees to continue.
 */
@Component({
  selector: 'app-accept-terms-page',
  imports: [Brand],
  templateUrl: './accept-terms-page.html',
  styleUrl: './accept-terms-page.css',
})
export class AcceptTermsPage {
  private readonly terms = inject(TermsAcceptanceService);
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly chat = inject(ChatMemory);

  protected readonly updatedOn = termsUpdatedOn;
  protected readonly agreed = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async accept(): Promise<void> {
    if (!this.agreed() || this.busy()) {
      return;
    }

    this.error.set(null);
    this.busy.set(true);

    try {
      await this.terms.accept();
    } catch {
      this.error.set('Your agreement could not be saved. Check your connection and try again.');
      this.busy.set(false);
      return;
    }

    await this.router.navigateByUrl('/');
  }

  protected async signOut(): Promise<void> {
    this.chat.reset();
    await this.session.signOut();
    await this.router.navigateByUrl('/sign-in');
  }

  protected setAgreed(event: Event): void {
    this.agreed.set((event.target as HTMLInputElement).checked);
  }
}
