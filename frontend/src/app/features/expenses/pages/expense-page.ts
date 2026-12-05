import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthSession } from '../../../core/auth-session';
import { ExpenseForm } from '../components/expense-form';
import { ExpenseList } from '../components/expense-list';
import { ExpenseTotals } from '../components/expense-totals';
import { Expense } from '../models/expense';
import { CurrencyTotal, ExpenseService } from '../services/expense-service';

@Component({
  selector: 'app-expense-page',
  imports: [ExpenseForm, ExpenseList, ExpenseTotals],
  templateUrl: './expense-page.html',
  styleUrl: './expense-page.css',
})
export class ExpensePage {
  private readonly expensesService = inject(ExpenseService);
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);

  protected readonly year = signal(new Date().getFullYear());
  protected readonly month = signal(new Date().getMonth() + 1);
  protected readonly expenses = signal<Expense[]>([]);
  protected readonly totals = signal<CurrencyTotal[]>([]);

  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
      new Date(this.year(), this.month() - 1, 1),
    ),
  );

  protected readonly defaultSpentOn = computed(
    () => `${this.year()}-${String(this.month()).padStart(2, '0')}-01`,
  );

  constructor() {
    void this.load();
  }

  protected async previousMonth(): Promise<void> {
    if (this.month() === 1) {
      this.month.set(12);
      this.year.update((year) => year - 1);
    } else {
      this.month.update((month) => month - 1);
    }

    await this.load();
  }

  protected async nextMonth(): Promise<void> {
    if (this.month() === 12) {
      this.month.set(1);
      this.year.update((year) => year + 1);
    } else {
      this.month.update((month) => month + 1);
    }

    await this.load();
  }

  protected async addExpense(expense: Expense): Promise<void> {
    await this.expensesService.add({
      ...expense,
      id: crypto.randomUUID(),
    });
    await this.load();
  }

  protected async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/sign-in');
  }

  private async load(): Promise<void> {
    const year = this.year();
    const month = this.month();
    this.expenses.set(await this.expensesService.expensesForMonth(year, month));
    this.totals.set(await this.expensesService.totalsForMonth(year, month));
  }
}
