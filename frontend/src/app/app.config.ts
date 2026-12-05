import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthSession } from './core/auth-session';
import './core/firebase';
import { FirestoreExpenseRepository } from './features/expenses/repository/firestore-expense-repository';
import { ExpenseService } from './features/expenses/services/expense-service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    {
      provide: ExpenseService,
      deps: [AuthSession],
      useFactory: (session: AuthSession) =>
        new ExpenseService(new FirestoreExpenseRepository(session)),
    },
  ],
};
