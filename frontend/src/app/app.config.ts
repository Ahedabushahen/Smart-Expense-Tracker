import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { FakeExpenseRepository } from './features/expenses/repository/fake-expense-repository';
import { ExpenseService } from './features/expenses/services/expense-service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    {
      provide: ExpenseService,
      useFactory: () => new ExpenseService(new FakeExpenseRepository()),
    },
  ],
};
