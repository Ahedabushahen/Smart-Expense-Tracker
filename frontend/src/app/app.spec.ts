import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { User } from 'firebase/auth';
import { App } from './app';
import { routes } from './app.routes';
import { AuthSession } from './core/auth-session';
import { FakeAiSuggestionRepository } from './features/expenses/ai/repository/fake-ai-suggestion-repository';
import { AiSuggestionService } from './features/expenses/ai/services/ai-suggestion-service';
import { PdfReceiptService } from './features/expenses/ai/services/pdf-receipt-service';
import { PhotoReceiptService } from './features/expenses/ai/services/photo-receipt-service';
import { ReceiptScanService } from './features/expenses/ai/services/receipt-scan-service';
import { ChatMemory } from './features/assistant/chat/chat-memory';
import { CHAT_REPOSITORY } from './features/assistant/chat/repository/chat-repository';
import { FakeChatRepository } from './features/assistant/chat/repository/fake-chat-repository';
import { FakeExpenseRepository } from './features/expenses/repository/fake-expense-repository';
import { ExpenseService } from './features/expenses/services/expense-service';
import { DocumentLibrary } from './features/assistant/documents/services/document-library';
import { IndexingService } from './features/assistant/documents/services/indexing-service';
import { FakeTermsAcceptanceRepository } from './features/legal/repository/fake-terms-acceptance-repository';
import { TermsAcceptanceService } from './features/legal/services/terms-acceptance-service';
import { termsVersion } from './features/legal/terms-content';

describe('App', () => {
  const signedInUser = { uid: 'user-1' } as User;
  let acceptedTerms: boolean;
  let signedIn: boolean;

  beforeEach(async () => {
    acceptedTerms = true;
    signedIn = true;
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
          provide: TermsAcceptanceService,
          useFactory: () =>
            new TermsAcceptanceService(
              new FakeTermsAcceptanceRepository(
                acceptedTerms ? { version: termsVersion, acceptedAt: '2026-12-16T00:00:00.000Z' } : null,
              ),
            ),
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
        { provide: CHAT_REPOSITORY, useFactory: () => new FakeChatRepository() },
        { provide: DocumentLibrary, useValue: { listSources: async () => [] } },
        { provide: IndexingService, useValue: { indexExpense: async () => 0, removeForExpense: async () => undefined } },
        {
          provide: AuthSession,
          useFactory: () => ({
            user: signal(signedIn ? signedInUser : null),
            ready: signal(true),
            whenReady: async () => undefined,
            userId: () => (signedIn ? signedInUser.uid : null),
            isSignedIn: () => signedIn,
            signOut: async () => undefined,
          }),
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

  it('asks a signed-in person to accept the terms before showing their expenses', async () => {
    acceptedTerms = false;
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');

    expect(TestBed.inject(Router).url).toBe('/accept-terms');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Before you continue');
  });

  it('lets anyone read the terms without signing in', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/terms');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Terms of Use');
  });

  it('opens the chat from the expense page and comes back', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');

    const link = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[href="/chat"]');
    expect(link?.textContent).toContain('Chat about my spending');
    link?.click();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/chat');
    expect(harness.routeNativeElement?.querySelector('[aria-label="Chat"]')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('a[href="/"][aria-label="Back to expenses"]')?.textContent).toContain(
      'Back to expenses',
    );

    harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[href="/"]')?.click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('keeps the chat after going back to expenses', async () => {
    TestBed.inject(ChatMemory).reset();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/chat');
    harness.fixture.detectChanges();

    const input = harness.routeNativeElement?.querySelector<HTMLTextAreaElement>('textarea');
    input!.value = 'hi';
    input!.dispatchEvent(new Event('input'));
    harness.fixture.detectChanges();
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    harness.fixture.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('hi');

    harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[href="/"]')?.click();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/');
    expect(harness.routeNativeElement?.querySelector('a[href="/chat"]')?.textContent).toContain('Continue chat');

    harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[href="/chat"]')?.click();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(TestBed.inject(Router).url).toBe('/chat');
    expect(harness.routeNativeElement?.querySelector('app-chat-empty-state')).toBeNull();
    expect(harness.routeNativeElement?.textContent).toContain('hi');
  });

  it('sends a signed-out visitor from the chat to sign-in', async () => {
    signedIn = false;
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/chat');

    expect(TestBed.inject(Router).url).toBe('/sign-in');
  });
});
