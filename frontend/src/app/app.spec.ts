import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { User } from 'firebase/auth';
import { App } from './app';
import { routes } from './app.routes';
import { AuthSession } from './core/auth-session';
import { FakeAiSuggestionRepository } from './features/ai/repository/fake-ai-suggestion-repository';
import { AiSuggestionService } from './features/ai/services/ai-suggestion-service';
import { PdfReceiptService } from './features/ai/services/pdf-receipt-service';
import { PhotoReceiptService } from './features/ai/services/photo-receipt-service';
import { ReceiptScanService } from './features/ai/services/receipt-scan-service';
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
          provide: AiSuggestionService,
          useFactory: () => new AiSuggestionService(new FakeAiSuggestionRepository()),
        },
        {
          provide: ReceiptScanService,
          useFactory: () => new ReceiptScanService(),
        },
        {
          provide: PdfReceiptService,
          useFactory: () =>
            new PdfReceiptService(
              { extractText: () => Promise.resolve({ rawText: '', message: '' }) },
              new ReceiptScanService(),
            ),
        },
        {
          provide: PhotoReceiptService,
          useFactory: () =>
            new PhotoReceiptService(
              { extractText: () => Promise.resolve('') },
              new ReceiptScanService(),
            ),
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
