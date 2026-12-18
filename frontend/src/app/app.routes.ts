import { Routes } from '@angular/router';
import { redirectIfSignedInGuard, requireAuthGuard } from './core/auth.guards';
import { SignInPage } from './features/auth/sign-in-page';
import { SignUpPage } from './features/auth/sign-up-page';
import { ExpensePage } from './features/expenses/pages/expense-page';
import { AcceptTermsPage } from './features/legal/accept-terms-page';
import { TermsPage } from './features/legal/terms-page';
import { requireAcceptedTermsGuard } from './features/legal/terms.guards';

export const routes: Routes = [
  {
    path: '',
    component: ExpensePage,
    canActivate: [requireAuthGuard, requireAcceptedTermsGuard],
  },
  {
    path: 'chat',
    // Loaded only when the chat is opened, so the first page stays small.
    loadComponent: () => import('./features/assistant/chat/pages/chat-page').then((module) => module.ChatPage),
    canActivate: [requireAuthGuard, requireAcceptedTermsGuard],
  },
  {
    path: 'accept-terms',
    component: AcceptTermsPage,
    canActivate: [requireAuthGuard],
  },
  {
    // Public, so it can be read before signing up.
    path: 'terms',
    component: TermsPage,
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
