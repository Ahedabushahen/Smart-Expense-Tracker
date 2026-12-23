import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthSession } from '../../core/auth-session';
import { TermsAcceptanceService } from './services/terms-acceptance-service';

const TERMS_READ_MS = 8000;

/**
 * Sends a signed-in person who has not accepted the current terms to the accept-terms page.
 * Not being signed in is the job of `requireAuthGuard`, so this guard lets that case through.
 */
export const requireAcceptedTermsGuard: CanActivateFn = async () => {
  const session = inject(AuthSession);
  const terms = inject(TermsAcceptanceService);
  const router = inject(Router);

  await session.whenReady();

  if (!session.userId()) {
    return true;
  }

  try {
    if (await readTerms(terms)) {
      return true;
    }
  } catch {
    // If the answer cannot be read, ask again instead of leaving the person on the sign-in page.
  }

  return router.createUrlTree(['/accept-terms']);
};

function readTerms(terms: TermsAcceptanceService): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('terms-timeout')), TERMS_READ_MS);
    terms.hasAcceptedCurrentTerms().then(
      (accepted) => {
        clearTimeout(timer);
        resolve(accepted);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
