import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ReceiptScan } from '../ai/components/receipt-scan';
import { AiSuggestion, CategoryOption } from '../ai/models/ai-suggestion';
import { defaultCategories } from '../ai/models/categories';
import { ReceiptScanResult } from '../ai/models/receipt-scan-result';
import { AiSuggestionService } from '../ai/services/ai-suggestion-service';
import { Expense } from '../models/expense';
import { ExpenseService } from '../services/expense-service';

@Component({
  selector: 'app-expense-form',
  imports: [ReceiptScan],
  templateUrl: './expense-form.html',
  styleUrl: './expense-form.css',
})
export class ExpenseForm {
  private readonly expenses = inject(ExpenseService);
  private readonly suggestions = inject(AiSuggestionService);

  readonly defaultSpentOn = input('');
  /** An expense to edit. While it is set, the form edits it instead of adding a new one. */
  readonly editing = input<Expense | null>(null);
  readonly added = output<Expense>();
  /** Emitted in edit mode, with the same id as the expense that was being edited. */
  readonly saved = output<Expense>();
  readonly cancelled = output<void>();
  /**
   * The text the receipt scan worked from, or an empty string when nothing was scanned. It is emitted
   * right before `added` or `saved`, so the page can make the receipt searchable once the expense is saved.
   */
  readonly receiptText = output<string>();

  protected readonly categories = defaultCategories;

  protected readonly amount = signal('');
  protected readonly currency = signal<'ILS' | 'USD'>('ILS');
  protected readonly category = signal('');
  protected readonly place = signal('');
  protected readonly note = signal('');
  protected readonly spentOn = signal('');
  protected readonly errors = signal<string[]>([]);
  protected readonly suggestion = signal<AiSuggestion | null>(null);
  protected readonly suggestionError = signal<string | null>(null);
  protected readonly suggesting = signal(false);
  protected readonly scanNotice = signal<string | null>(null);
  /** The text the scanner worked from, so the person can see why a field came out wrong. */
  protected readonly scanText = signal<string | null>(null);
  protected readonly scanSource = signal('');

  constructor() {
    // Opening an expense fills the form with it. Closing it (save or cancel) empties the form again.
    effect(() => {
      const expense = this.editing();
      untracked(() => (expense ? this.fillFrom(expense) : this.clear()));
    });

    // A new expense starts on the month being shown, but an edit keeps its own date.
    effect(() => {
      const defaultDate = this.defaultSpentOn();
      untracked(() => {
        if (!this.editing()) {
          this.spentOn.set(defaultDate);
        }
      });
    });
  }

  protected cancelEdit(): void {
    this.cancelled.emit();
  }

  private fillFrom(expense: Expense): void {
    this.amount.set((expense.amountMinor / 100).toFixed(2));
    this.currency.set(expense.currency === 'USD' ? 'USD' : 'ILS');
    this.category.set(expense.category);
    this.place.set(expense.place);
    this.note.set(expense.note);
    this.spentOn.set(expense.spentOn);
    this.errors.set([]);
    this.suggestion.set(null);
    this.suggestionError.set(null);
    this.scanNotice.set(null);
    this.scanText.set(null);
  }

  private clear(): void {
    this.amount.set('');
    this.currency.set('ILS');
    this.category.set('');
    this.place.set('');
    this.note.set('');
    this.spentOn.set(this.defaultSpentOn());
    this.errors.set([]);
    this.suggestion.set(null);
    this.suggestionError.set(null);
    this.scanNotice.set(null);
    this.scanText.set(null);
  }

  protected inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected currencyValue(event: Event): 'ILS' | 'USD' {
    return (event.target as HTMLSelectElement).value === 'USD' ? 'USD' : 'ILS';
  }

  protected async suggestCategory(): Promise<void> {
    this.suggestion.set(null);
    this.suggestionError.set(null);
    this.suggesting.set(true);

    try {
      const hint = [this.place(), this.note()].map((part) => part.trim()).filter(Boolean).join(' ');
      this.suggestion.set(await this.suggestions.suggest(hint));
    } catch (error) {
      this.suggestionError.set(
        error instanceof Error ? error.message : 'The suggestion could not be loaded.',
      );
    } finally {
      this.suggesting.set(false);
    }
  }

  protected chooseOption(option: CategoryOption): void {
    this.category.set(option.category);
    this.suggestion.set(null);
  }

  protected dismissSuggestion(): void {
    this.suggestion.set(null);
  }

  /** Fills the fields the scan found. It never saves; the person still checks and presses Add. */
  protected applyScan(result: ReceiptScanResult): void {
    const missing: string[] = [];

    if (result.amountMinor !== null) {
      this.amount.set((result.amountMinor / 100).toFixed(2));
    } else {
      missing.push('amount');
    }

    if (result.currency === 'ILS' || result.currency === 'USD') {
      this.currency.set(result.currency);
    }

    if (result.category !== '') {
      this.category.set(result.category);
    } else {
      missing.push('category');
    }

    if (result.place !== '') {
      this.place.set(result.place);
    }

    if (result.note !== '') {
      this.note.set(result.note);
    }

    if (result.spentOn !== '') {
      this.spentOn.set(result.spentOn);
    } else {
      missing.push('date');
    }

    this.errors.set([]);
    this.suggestion.set(null);
    this.scanText.set(result.rawText);
    this.scanSource.set(describeSource(result.source));
    this.scanNotice.set(
      missing.length === 0
        ? 'Receipt scanned. Check the values below, then press "Add expense".'
        : `Receipt scanned. Could not find: ${missing.join(', ')}. Fill those in yourself, then press "Add expense".`,
    );
  }

  protected submit(event: Event): void {
    event.preventDefault();

    const editing = this.editing();
    const expense: Expense = {
      id: editing?.id ?? '',
      amountMinor: toMinorUnits(this.amount()),
      currency: this.currency(),
      category: this.category(),
      place: this.place(),
      note: this.note(),
      spentOn: this.spentOn(),
    };
    const errors = this.expenses.validate(expense);

    if (errors.length > 0) {
      this.errors.set(errors);
      return;
    }

    this.receiptText.emit(this.scanText() ?? '');

    if (editing) {
      // The page closes the edit, which empties the form.
      this.saved.emit(expense);
      return;
    }

    this.added.emit(expense);
    this.clear();
  }
}

function toMinorUnits(amount: string): number {
  const trimmed = amount.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);

  if (!match) {
    return Number.NaN;
  }

  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  return whole * 100 + fraction;
}

function describeSource(source: string): string {
  switch (source) {
    case 'pdf-text':
      return 'the PDF';
    case 'photo-ocr':
    case 'photo-ai':
      return 'the photo';
    default:
      return 'the receipt';
  }
}
