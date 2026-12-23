import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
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
const pad = (value: number) => String(value).padStart(2, '0');
const thisMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
const earlier = new Date(now.getFullYear(), now.getMonth() - 1, 15);
const earlierMonth = `${earlier.getFullYear()}-${pad(earlier.getMonth() + 1)}`;
const lastYear = now.getFullYear() - 1;

const expenses: Expense[] = [
  {
    id: 'a',
    amountMinor: 1000,
    currency: 'ILS',
    category: 'Groceries',
    place: '',
    note: 'Milk and bread',
    spentOn: `${thisMonth}-05`,
  },
  {
    id: 'b',
    amountMinor: 2500,
    currency: 'ILS',
    category: 'Travel',
    place: '',
    note: 'Train ticket',
    spentOn: `${thisMonth}-06`,
  },
  {
    id: 'c',
    amountMinor: 700,
    currency: 'ILS',
    category: 'Food & Dining',
    place: '',
    note: 'Old coffee',
    spentOn: `${earlierMonth}-15`,
  },
  {
    id: 'd',
    amountMinor: 70000,
    currency: 'ILS',
    category: 'Travel',
    place: '',
    note: 'Last year trip',
    spentOn: `${lastYear}-06-10`,
  },
];

function monthName(year: number, month: number): string {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
}

describe('ExpensePage month and year navigation', () => {
  function setup(queryParams: Record<string, string> = {}) {
    const user = { uid: 'user-1' } as User;
    const repository: ExpenseRepository = {
      list: () => Promise.resolve(expenses.map((expense) => ({ ...expense }))),
      add: (expense) => Promise.resolve(expense),
      update: (expense) => Promise.resolve(expense),
      remove: () => Promise.resolve(),
    };
    const scanner = () => new ReceiptScanService();

    TestBed.configureTestingModule({
      imports: [ExpensePage],
      providers: [
        provideRouter([]),
        { provide: IndexingService, useValue: indexingStub() },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap(queryParams)) } },
        { provide: ExpenseService, useFactory: () => new ExpenseService(repository) },
        {
          provide: AiSuggestionService,
          useFactory: () => new AiSuggestionService(new FakeAiSuggestionRepository()),
        },
        { provide: ReceiptScanService, useFactory: scanner },
        {
          provide: PdfReceiptService,
          useFactory: () =>
            new PdfReceiptService(
              { extractText: () => Promise.resolve({ rawText: '', message: '' }) },
              scanner(),
            ),
        },
        {
          provide: PhotoReceiptService,
          useFactory: () =>
            new PhotoReceiptService({ extractText: () => Promise.resolve('') }, scanner()),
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
    return { fixture, compiled: fixture.nativeElement as HTMLElement };
  }

  async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
    for (let round = 0; round < 3; round++) {
      await fixture.whenStable();
      fixture.detectChanges();
    }
  }

  function button(compiled: HTMLElement, text: string): HTMLButtonElement {
    return [...compiled.querySelectorAll('button')].find((item) =>
      item.textContent?.trim().includes(text),
    ) as HTMLButtonElement;
  }

  function byLabel(compiled: HTMLElement, label: string): HTMLButtonElement {
    return compiled.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
  }

  const rows = (compiled: HTMLElement) => compiled.querySelectorAll('app-expense-list li');
  const pickerLabel = (compiled: HTMLElement) =>
    compiled.querySelector('app-month-picker .label')?.textContent ?? '';

  it('shows this month first, with the "This month" button switched off', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);

    expect(pickerLabel(compiled)).toContain(monthName(now.getFullYear(), now.getMonth() + 1));
    expect(rows(compiled)).toHaveLength(2);
    expect(button(compiled, 'This month').disabled).toBe(true);
  });

  it('the arrows move between months, and "This month" brings the person back', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);

    byLabel(compiled, 'Previous month').click();
    await settle(fixture);

    expect(pickerLabel(compiled)).toContain(
      monthName(earlier.getFullYear(), earlier.getMonth() + 1),
    );
    expect(compiled.textContent).toContain('Old coffee');
    expect(rows(compiled)).toHaveLength(1);
    expect(button(compiled, 'This month').disabled).toBe(false);

    button(compiled, 'This month').click();
    await settle(fixture);

    expect(rows(compiled)).toHaveLength(2);
    expect(compiled.textContent).toContain('Milk and bread');
    expect(button(compiled, 'This month').disabled).toBe(true);
  });

  it('clicking the month opens every month, and a year can be picked too', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);
    expect(compiled.querySelector('[role="dialog"]')).toBeNull();

    (compiled.querySelector('app-month-picker .label') as HTMLButtonElement).click();
    fixture.detectChanges();

    const dialog = compiled.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog.querySelectorAll('.cell')).toHaveLength(12);
    expect(dialog.textContent).toContain(String(now.getFullYear()));
    expect(dialog.querySelector('.cell.selected')?.getAttribute('aria-label')).toBe(
      monthName(now.getFullYear(), now.getMonth() + 1),
    );

    byLabel(compiled, 'Previous year').click();
    fixture.detectChanges();
    expect(dialog.textContent).toContain(String(lastYear));
    expect(dialog.querySelector('.cell.selected')).toBeNull();

    byLabel(compiled, monthName(lastYear, 6)).click();
    await settle(fixture);

    expect(compiled.querySelector('[role="dialog"]')).toBeNull();
    expect(pickerLabel(compiled)).toContain(monthName(lastYear, 6));
    expect(compiled.textContent).toContain('Last year trip');
    expect(rows(compiled)).toHaveLength(1);
  });

  it('closes the month list with Escape', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);

    (compiled.querySelector('app-month-picker .label') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('[role="dialog"]')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(compiled.querySelector('[role="dialog"]')).toBeNull();
  });

  it('shows charts for the year, with the numbers of that year only', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);

    button(compiled, 'Year overview').click();
    await settle(fixture);

    const overview = compiled.querySelector('app-year-overview') as HTMLElement;
    expect(overview.textContent).toContain(`Your ${now.getFullYear()} in numbers`);
    expect(overview.querySelectorAll('.column')).toHaveLength(12);
    // 10.00 + 25.00 + 7.00 this year. The 700.00 trip belongs to last year.
    expect(overview.querySelector('.stat.main')?.textContent).toContain('42.00');
    expect(overview.querySelector('.donut')).not.toBeNull();
    expect(overview.querySelector('.legend')?.textContent).toContain('Travel');
    expect(compiled.querySelector('app-expense-list')).toBeNull();
    expect(compiled.querySelector('app-month-picker')).toBeNull();
  });

  it('changes the year and shows its data', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);
    button(compiled, 'Year overview').click();
    await settle(fixture);

    const select = compiled.querySelector('select[name="year"]') as HTMLSelectElement;
    expect([...select.options].map((option) => option.value)).toContain(String(lastYear));
    select.value = String(lastYear);
    select.dispatchEvent(new Event('change'));
    await settle(fixture);

    const overview = compiled.querySelector('app-year-overview') as HTMLElement;
    expect(overview.textContent).toContain(`Your ${lastYear} in numbers`);
    expect(overview.querySelector('.stat.main')?.textContent).toContain('700.00');
    expect(overview.textContent).toContain('June');

    byLabel(compiled, 'Next year').click();
    await settle(fixture);
    expect(overview.textContent).toContain(`Your ${now.getFullYear()} in numbers`);
  });

  it('says so when a year has no expenses', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);
    button(compiled, 'Year overview').click();
    await settle(fixture);

    byLabel(compiled, 'Next year').click();
    await settle(fixture);

    expect(compiled.querySelector('app-year-overview')?.textContent).toContain(
      `No expenses recorded in ${now.getFullYear() + 1}.`,
    );
    expect(compiled.querySelectorAll('.column')).toHaveLength(0);
  });

  it('opens a month when its bar is clicked', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);
    button(compiled, 'Year overview').click();
    await settle(fixture);

    byLabel(
      compiled,
      `${monthName(earlier.getFullYear(), earlier.getMonth() + 1)}: ILS ₪7.00. Open this month.`,
    ).click();
    await settle(fixture);

    expect(compiled.querySelector('app-year-overview')).toBeNull();
    expect(pickerLabel(compiled)).toContain(
      monthName(earlier.getFullYear(), earlier.getMonth() + 1),
    );
    expect(compiled.textContent).toContain('Old coffee');
  });

  it('goes back to the transactions when Month is pressed', async () => {
    const { fixture, compiled } = setup();
    await settle(fixture);

    button(compiled, 'Year overview').click();
    await settle(fixture);
    expect(compiled.querySelector('app-expense-list')).toBeNull();

    button(compiled, 'Month').click();
    await settle(fixture);

    expect(rows(compiled)).toHaveLength(2);
    expect(compiled.querySelector('app-year-overview')).toBeNull();
  });

  describe('opening an expense from a chat source (?expense=<id>)', () => {
    it('shows the month of that expense and points at its row', async () => {
      const { fixture, compiled } = setup({ expense: 'c' });
      await settle(fixture);

      expect(pickerLabel(compiled)).toContain(monthName(earlier.getFullYear(), earlier.getMonth() + 1));
      expect(compiled.querySelector('app-expense-list li.highlighted')?.textContent).toContain('Old coffee');
      expect(rows(compiled)).toHaveLength(1);
    });

    it('switches from the year overview to the month view', async () => {
      const { fixture, compiled } = setup({ expense: 'a' });
      await settle(fixture);

      expect(compiled.querySelector('app-expense-list li.highlighted')?.textContent).toContain('Milk and bread');
    });

    it('says so when that expense no longer exists', async () => {
      const { fixture, compiled } = setup({ expense: 'deleted-one' });
      await settle(fixture);

      expect(compiled.querySelector('[role="alert"]')?.textContent).toContain('could not be found');
      expect(compiled.querySelector('app-expense-list li.highlighted')).toBeNull();
    });

    it('points at nothing when there is no ?expense parameter', async () => {
      const { fixture, compiled } = setup();
      await settle(fixture);

      expect(compiled.querySelector('app-expense-list li.highlighted')).toBeNull();
    });
  });
});
