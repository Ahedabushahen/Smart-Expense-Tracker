import { Component, input } from '@angular/core';
import { formatCurrency } from '../../../shared/format-currency';
import { CurrencyTotal } from '../services/expense-service';

@Component({
  selector: 'app-expense-totals',
  templateUrl: './expense-totals.html',
  styleUrl: './expense-totals.css',
})
export class ExpenseTotals {
  readonly totals = input.required<CurrencyTotal[]>();
  protected readonly formatCurrency = formatCurrency;
}
