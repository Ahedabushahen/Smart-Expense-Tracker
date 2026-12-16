import { Component, input, output, signal } from '@angular/core';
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

  readonly edit = output<Expense>();
  readonly remove = output<Expense>();

  protected readonly formatCurrency = formatCurrency;
  /** The row that is asking "Delete this expense?". Only one at a time. */
  protected readonly confirmingId = signal<string | null>(null);

  protected askToDelete(expense: Expense): void {
    this.confirmingId.set(expense.id);
  }

  protected cancelDelete(): void {
    this.confirmingId.set(null);
  }

  protected confirmDelete(expense: Expense): void {
    this.confirmingId.set(null);
    this.remove.emit(expense);
  }
}
