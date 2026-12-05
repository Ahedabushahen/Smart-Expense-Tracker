import { Component, effect, inject, input, output, signal } from '@angular/core';
import { Expense } from '../models/expense';
import { ExpenseService } from '../services/expense-service';

@Component({
  selector: 'app-expense-form',
  templateUrl: './expense-form.html',
  styleUrl: './expense-form.css',
})
export class ExpenseForm {
  private readonly expenses = inject(ExpenseService);

  readonly defaultSpentOn = input('');
  readonly added = output<Expense>();

  protected readonly amount = signal('');
  protected readonly currency = signal<'ILS' | 'USD'>('ILS');
  protected readonly category = signal('');
  protected readonly note = signal('');
  protected readonly spentOn = signal('');
  protected readonly errors = signal<string[]>([]);

  constructor() {
    effect(() => {
      this.spentOn.set(this.defaultSpentOn());
    });
  }

  protected inputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected currencyValue(event: Event): 'ILS' | 'USD' {
    return (event.target as HTMLSelectElement).value === 'USD' ? 'USD' : 'ILS';
  }

  protected submit(event: Event): void {
    event.preventDefault();

    const expense: Expense = {
      id: '',
      amountMinor: toMinorUnits(this.amount()),
      currency: this.currency(),
      category: this.category(),
      note: this.note(),
      spentOn: this.spentOn(),
    };
    const errors = this.expenses.validate(expense);

    if (errors.length > 0) {
      this.errors.set(errors);
      return;
    }

    this.added.emit(expense);
    this.amount.set('');
    this.currency.set('ILS');
    this.category.set('');
    this.note.set('');
    this.spentOn.set(this.defaultSpentOn());
    this.errors.set([]);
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
