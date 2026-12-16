import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthSession } from '../../core/auth-session';
import { TermsAcceptanceService } from './services/terms-acceptance-service';

/**
 * Sends a signed-in person who has not accepted the current terms to the accept-terms page.
 * Not being signed in is the job of `requireAuthGuard`, so this guard lets that case through.
 */
export const requireAcceptedTermsGuard: CanActivateFn = async () => {
  const session = inject(AuthSession);
  const terms = inject(TermsAcceptanceService);
  const router = inject(Router);

  await session.whenReady();

  if (!session.user()) {
    return true;
  }

  try {
    if (await terms.hasAcceptedCurrentTerms()) {
      return true;
    }
  } catch {
    // If the answer cannot be read, ask again instead of letting the person in unchecked.
  }

  return router.createUrlTree(['/accept-terms']);
};
