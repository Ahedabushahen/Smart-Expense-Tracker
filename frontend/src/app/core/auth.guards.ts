import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthSession } from './auth-session';

export const requireAuthGuard: CanActivateFn = async () => {
  const session = inject(AuthSession);
  const router = inject(Router);

  await session.whenReady();

  if (!session.isSignedIn()) {
    return router.createUrlTree(['/sign-in']);
  }

  return true;
};

export const redirectIfSignedInGuard: CanActivateFn = async () => {
  const session = inject(AuthSession);
  const router = inject(Router);

  await session.whenReady();

  if (session.isSignedIn()) {
    return router.createUrlTree(['/']);
  }

  return true;
};
