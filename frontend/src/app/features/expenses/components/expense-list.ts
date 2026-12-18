import { afterNextRender, Component, ElementRef, inject, Injector, input, output, signal } from '@angular/core';
import { formatCurrency } from '../../../shared/format-currency';
import { Expense } from '../models/expense';

@Component({
  selector: 'app-expense-list',
  templateUrl: './expense-list.html',
  styleUrl: './expense-list.css',
})
export class ExpenseList {
  readonly expenses = input.required<Expense[]>();
  /** The expense currently open in the form, so its row can be highlighted. */
  readonly editingId = input<string | null>(null);
  /** An expense to point out, for example one a chat answer used as its source. */
  readonly highlightId = input<string | null>(null);

  readonly edit = output<Expense>();
  readonly remove = output<Expense>();

  protected readonly formatCurrency = formatCurrency;
  /** The row that is asking "Delete this expense?". Only one at a time. */
  protected readonly confirmingId = signal<string | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected askToDelete(expense: Expense): void {
    this.confirmingId.set(expense.id);
    // The Delete button disappears, so keyboard focus moves to the safe choice.
    this.focusAfterRender('.confirm .btn-secondary');
  }

  protected cancelDelete(): void {
    const id = this.confirmingId();
    this.confirmingId.set(null);
    // Back to the row's Delete button, so keyboard focus is not lost.
    this.focusAfterRender(`[data-expense-id="${id}"] .actions .danger`);
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }

  protected confirmDelete(expense: Expense): void {
    this.confirmingId.set(null);
    this.remove.emit(expense);
  }
}
