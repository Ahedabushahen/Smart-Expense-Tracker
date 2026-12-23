import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { User } from 'firebase/auth';
import { AuthSession } from '../../../core/auth-session';
import { FakeAiSuggestionRepository } from '../ai/repository/fake-ai-suggestion-repository';
import { AiSuggestionService } from '../ai/services/ai-suggestion-service';
import { PdfReceiptService } from '../ai/services/pdf-receipt-service';
import { PhotoReceiptService } from '../ai/services/photo-receipt-service';
import { ReceiptScanService } from '../ai/services/receipt-scan-service';
import { IndexingService } from '../../assistant/documents/services/indexing-service';
import { Expense } from '../models/expense';
import { ExpenseRepository } from '../repository/expense-repository';
import { ExpenseService } from '../services/expense-service';
import { ExpensePage } from './expense-page';

/** Stands in for the indexing service, which needs a backend and Firestore. */
function indexingStub() {
  return { indexExpense: vi.fn(async () => 0), removeForExpense: vi.fn(async () => undefined) };
}

const now = new Date();
const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

function seed(): Expense[] {
  return [
    { id: 'a', amountMinor: 1000, currency: 'ILS', category: 'Groceries', place: '', note: 'Milk and bread', spentOn: `${thisMonth}-05` },
    { id: 'b', amountMinor: 2500, currency: 'ILS', category: 'Travel', place: '', note: 'Train ticket', spentOn: `${thisMonth}-06` },
  ];
}

/** An in-memory repository whose failures can be switched on, like a dropped connection. */
function memoryRepository() {
  const saved = seed();
  const state = { failNextChange: false };
  const guard = () => {
    if (state.failNextChange) {
      state.failNextChange = false;
      return Promise.reject(new Error('Network is down.'));
    }
    return null;
  };

  const repository: ExpenseRepository = {
    list: () => Promise.resolve(saved.map((expense) => ({ ...expense }))),
    add: (expense) => guard() ?? (saved.push(expense), Promise.resolve(expense)),
    update: (expense) =>
      guard() ?? (saved.splice(saved.findIndex((item) => item.id === expense.id), 1, expense), Promise.resolve(expense)),
    remove: (id) =>
      guard() ?? (saved.splice(saved.findIndex((item) => item.id === id), 1), Promise.resolve()),
  };

  return { repository, saved, state };
}

describe('ExpensePage edit and delete', () => {
  function setup() {
    const memory = memoryRepository();
    const user = { uid: 'user-1' } as User;
    const scanner = () => new ReceiptScanService();
    const indexing = indexingStub();

    TestBed.configureTestingModule({
      imports: [ExpensePage],
      providers: [
        provideRouter([]),
        { provide: IndexingService, useValue: indexing },
        { provide: ExpenseService, useFactory: () => new ExpenseService(memory.repository) },
        { provide: AiSuggestionService, useFactory: () => new AiSuggestionService(new FakeAiSuggestionRepository()) },
        { provide: ReceiptScanService, useFactory: scanner },
        {
          provide: PdfReceiptService,
          useFactory: () => new PdfReceiptService({ extractText: () => Promise.resolve({ rawText: '', message: '' }) }, scanner()),
        },
        {
          provide: PhotoReceiptService,
          useFactory: () => new PhotoReceiptService({ extractText: () => Promise.resolve('') }, scanner()),
        },
        {
          provide: AuthSession,
          useValue: {
            user: signal(user),
            ready: signal(true),
            whenReady: async () => undefined,
            userId: () => user.uid,
            isSignedIn: () => true,
            signOut: async () => undefined,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(ExpensePage);
    return { fixture, compiled: fixture.nativeElement as HTMLElement, indexing, ...memory };
  }

  async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function rowButton(compiled: HTMLElement, rowText: string, label: string): HTMLButtonElement {
    const row = [...compiled.querySelectorAll('app-expense-list li')].find((item) => item.textContent?.includes(rowText));
    return [...(row?.querySelectorAll('button') ?? [])].find((button) =>
      button.textContent?.includes(label),
    ) as HTMLButtonElement;
  }

  function field(compiled: HTMLElement, name: string): HTMLInputElement {
    return compiled.querySelector(`[name="${name}"]`) as HTMLInputElement;
  }

  function type(compiled: HTMLElement, name: string, value: string): void {
    field(compiled, name).value = value;
    field(compiled, name).dispatchEvent(new Event('input'));
  }

  function press(compiled: HTMLElement, label: string): void {
    ([...compiled.querySelectorAll('button')].find((button) => button.textContent?.includes(label)) as HTMLButtonElement).click();
  }

  it('edits an expense: the list and the totals show the new values', async () => {
    const { fixture, compiled, saved } = setup();
    await settle(fixture);
    expect(compiled.textContent).toContain('10.00');

    rowButton(compiled, 'Milk and bread', 'Edit').click();
    fixture.detectChanges();
    expect(field(compiled, 'amount').value).toBe('10.00');
    expect(compiled.querySelector('app-expense-list li.editing')?.textContent).toContain('Milk and bread');

    type(compiled, 'amount', '12.50');
    type(compiled, 'note', 'Milk, bread and eggs');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(saved.find((expense) => expense.id === 'a')).toMatchObject({ amountMinor: 1250, note: 'Milk, bread and eggs' });
    expect(compiled.textContent).toContain('Milk, bread and eggs');
    expect(compiled.textContent).toContain('₪37.50');
    expect(compiled.querySelectorAll('app-expense-list li')).toHaveLength(2);
    expect(compiled.textContent).toContain('Add an expense');
    expect(compiled.querySelector('app-expense-list li.editing')).toBeNull();
  });

  it('cancelling an edit changes nothing', async () => {
    const { fixture, compiled, saved } = setup();
    await settle(fixture);

    rowButton(compiled, 'Train ticket', 'Edit').click();
    fixture.detectChanges();
    type(compiled, 'amount', '99');
    press(compiled, 'Cancel');
    await settle(fixture);

    expect(saved.find((expense) => expense.id === 'b')?.amountMinor).toBe(2500);
    expect(compiled.textContent).toContain('Add an expense');
    expect(field(compiled, 'amount').value).toBe('');
  });

  it('deletes an expense after confirming, and the totals update', async () => {
    const { fixture, compiled, saved } = setup();
    await settle(fixture);

    rowButton(compiled, 'Train ticket', 'Delete').click();
    fixture.detectChanges();
    expect(saved).toHaveLength(2);

    rowButton(compiled, 'Train ticket', 'Yes, delete').click();
    await settle(fixture);

    expect(saved.map((expense) => expense.id)).toEqual(['a']);
    expect(compiled.textContent).not.toContain('Train ticket');
    expect(compiled.querySelectorAll('app-expense-list li')).toHaveLength(1);
    expect(compiled.textContent).toContain('₪10.00');
  });

  it('closes the form when the expense open in it is deleted', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);

    rowButton(compiled, 'Milk and bread', 'Edit').click();
    fixture.detectChanges();
    rowButton(compiled, 'Milk and bread', 'Delete').click();
    fixture.detectChanges();
    rowButton(compiled, 'Milk and bread', 'Yes, delete').click();
    await settle(fixture);

    expect(compiled.textContent).toContain('Add an expense');
    expect(field(compiled, 'amount').value).toBe('');
  });

  it('shows an error and keeps the form open with the typed values when saving fails', async () => {
    const { fixture, compiled, saved, state } = setup();
    await settle(fixture);

    rowButton(compiled, 'Milk and bread', 'Edit').click();
    fixture.detectChanges();
    type(compiled, 'amount', '77');
    state.failNextChange = true;
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('The changes could not be saved. Network is down.');
    expect(saved.find((expense) => expense.id === 'a')?.amountMinor).toBe(1000);
    expect(field(compiled, 'amount').value).toBe('77');
    expect(compiled.textContent).toContain('Save changes');
  });

  it('shows an error and keeps the expense when deleting fails', async () => {
    const { fixture, compiled, saved, state } = setup();
    await settle(fixture);

    rowButton(compiled, 'Train ticket', 'Delete').click();
    fixture.detectChanges();
    state.failNextChange = true;
    rowButton(compiled, 'Train ticket', 'Yes, delete').click();
    await settle(fixture);

    expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('The expense could not be deleted.');
    expect(saved).toHaveLength(2);
    expect(compiled.textContent).toContain('Train ticket');
  });

  it('still adds new expenses', async () => {
    const { fixture, compiled, saved } = setup();
    await settle(fixture);

    type(compiled, 'amount', '5');
    type(compiled, 'category', 'Other');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(saved).toHaveLength(3);
    expect(compiled.querySelectorAll('app-expense-list li')).toHaveLength(3);
  });

  it('makes a new expense searchable after it is saved, without waiting for it', async () => {
    const { fixture, compiled, saved, indexing } = setup();
    await settle(fixture);

    type(compiled, 'amount', '30');
    type(compiled, 'category', 'Groceries');
    type(compiled, 'note', 'Supermarket shopping for the weekend');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle(fixture);

    const added = saved.find((expense) => expense.note === 'Supermarket shopping for the weekend');
    expect(added).toBeDefined();
    expect(indexing.indexExpense).toHaveBeenCalledWith(added, undefined);
  });

  it('keeps the expense when indexing is slow or fails', async () => {
    const { fixture, compiled, saved, indexing } = setup();
    indexing.indexExpense.mockImplementation(() => new Promise<number>(() => undefined));
    await settle(fixture);

    type(compiled, 'amount', '30');
    type(compiled, 'category', 'Groceries');
    type(compiled, 'note', 'Supermarket shopping for the weekend');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(saved).toHaveLength(3);
    expect(compiled.querySelector('[role="alert"]')).toBeNull();
  });

  it('does not index an expense that failed to save', async () => {
    const { fixture, compiled, state, indexing } = setup();
    await settle(fixture);

    type(compiled, 'amount', '30');
    type(compiled, 'category', 'Groceries');
    type(compiled, 'note', 'Supermarket shopping for the weekend');
    state.failNextChange = true;
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(indexing.indexExpense).not.toHaveBeenCalled();
  });

  it('indexes an edited expense again', async () => {
    const { fixture, compiled, indexing } = setup();
    await settle(fixture);

    rowButton(compiled, 'Milk and bread', 'Edit').click();
    fixture.detectChanges();
    type(compiled, 'note', 'Milk, bread and eggs for the whole week');
    compiled.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle(fixture);

    expect(indexing.indexExpense).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', note: 'Milk, bread and eggs for the whole week' }), undefined);
  });

  it('removes the chunks of an expense that is deleted', async () => {
    const { fixture, compiled, indexing } = setup();
    await settle(fixture);

    rowButton(compiled, 'Train ticket', 'Delete').click();
    fixture.detectChanges();
    rowButton(compiled, 'Train ticket', 'Yes, delete').click();
    await settle(fixture);

    expect(indexing.removeForExpense).toHaveBeenCalledWith('b');
  });

  it('keeps the chunks when deleting fails', async () => {
    const { fixture, compiled, state, indexing } = setup();
    await settle(fixture);

    rowButton(compiled, 'Train ticket', 'Delete').click();
    fixture.detectChanges();
    state.failNextChange = true;
    rowButton(compiled, 'Train ticket', 'Yes, delete').click();
    await settle(fixture);

    expect(indexing.removeForExpense).not.toHaveBeenCalled();
  });
});
