import { Routes } from '@angular/router';
import { redirectIfSignedInGuard, requireAuthGuard } from './core/auth.guards';
import { SignInPage } from './features/auth/sign-in-page';
import { SignUpPage } from './features/auth/sign-up-page';
import { ExpensePage } from './features/expenses/pages/expense-page';

export const routes: Routes = [
  {
    path: '',
    component: ExpensePage,
    canActivate: [requireAuthGuard],
  },
  {
    path: 'sign-in',
    component: SignInPage,
    canActivate: [redirectIfSignedInGuard],
  },
  {
    path: 'sign-up',
    component: SignUpPage,
    canActivate: [redirectIfSignedInGuard],
  },
];
