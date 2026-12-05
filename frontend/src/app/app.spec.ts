import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { User } from 'firebase/auth';
import { App } from './app';
import { routes } from './app.routes';
import { AuthSession } from './core/auth-session';
import { FakeExpenseRepository } from './features/expenses/repository/fake-expense-repository';
import { ExpenseService } from './features/expenses/services/expense-service';

describe('App', () => {
  const signedInUser = { uid: 'user-1' } as User;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        {
          provide: ExpenseService,
          useFactory: () => new ExpenseService(new FakeExpenseRepository()),
        },
        {
          provide: AuthSession,
          useValue: {
            user: signal(signedInUser),
            ready: signal(true),
            whenReady: async () => undefined,
            userId: () => signedInUser.uid,
            signOut: async () => undefined,
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the expense screen when signed in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Expenses');
  });
});
