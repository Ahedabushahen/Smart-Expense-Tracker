import { Component, input } from '@angular/core';
import { formatCurrency } from '../../../shared/format-currency';
import { Expense } from '../models/expense';

@Component({
  selector: 'app-expense-list',
  templateUrl: './expense-list.html',
  styleUrl: './expense-list.css',
})
export class ExpenseList {
  readonly expenses = input.required<Expense[]>();
  protected readonly formatCurrency = formatCurrency;
}
