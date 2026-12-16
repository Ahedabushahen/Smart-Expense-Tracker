import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSession } from '../../../core/auth-session';
import { MonthInsightPanel } from '../../ai/components/month-insight-panel';
import { MonthInsight } from '../../ai/models/month-insight';
import { MonthInsightService } from '../../ai/services/month-insight-service';
import { ExpenseForm } from '../components/expense-form';
import { ExpenseList } from '../components/expense-list';
import { ExpenseTotals } from '../components/expense-totals';
import { MonthChoice, MonthPicker } from '../components/month-picker';
import { YearOverview } from '../components/year-overview';
import { Expense } from '../models/expense';
import { CurrencyTotal, ExpenseService } from '../services/expense-service';

@Component({
  selector: 'app-expense-page',
  imports: [
    ExpenseForm,
    ExpenseList,
    ExpenseTotals,
    MonthInsightPanel,
    MonthPicker,
    RouterLink,
    YearOverview,
  ],
  templateUrl: './expense-page.html',
  styleUrl: './expense-page.css',
})
export class ExpensePage {
  private readonly expensesService = inject(ExpenseService);
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly insights = inject(MonthInsightService);

  protected readonly year = signal(new Date().getFullYear());
  protected readonly month = signal(new Date().getMonth() + 1);
  protected readonly expenses = signal<Expense[]>([]);
  protected readonly totals = signal<CurrencyTotal[]>([]);
  protected readonly insight = signal<MonthInsight | null>(null);
  protected readonly insightError = signal<string | null>(null);
  protected readonly editing = signal<Expense | null>(null);
  protected readonly actionError = signal<string | null>(null);

  /** "month" shows one month's transactions, "year" shows charts for a whole year. */
  protected readonly view = signal<'month' | 'year'>('month');
  protected readonly reportYear = signal(new Date().getFullYear());
  protected readonly yearExpenses = signal<Expense[]>([]);
  protected readonly previousYearExpenses = signal<Expense[]>([]);
  protected readonly yearsWithData = signal<number[]>([]);

  protected readonly isThisMonth = computed(() => {
    const now = new Date();
    return this.year() === now.getFullYear() && this.month() === now.getMonth() + 1;
  });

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

  /** Shows the month the person chose, from the month picker or from a bar in the year charts. */
  protected async goToMonth(choice: MonthChoice): Promise<void> {
    this.year.set(choice.year);
    this.month.set(choice.month);
    this.view.set('month');
    await this.load();
  }

  protected async goToThisMonth(): Promise<void> {
    const now = new Date();
    await this.goToMonth({ year: now.getFullYear(), month: now.getMonth() + 1 });
  }

  protected async showMonthView(): Promise<void> {
    this.view.set('month');
  }

  protected async showYearView(): Promise<void> {
    this.view.set('year');
    // Start on the year the person was looking at.
    this.reportYear.set(this.year());
    await this.loadYear();
  }

  protected async changeReportYear(year: number): Promise<void> {
    if (!Number.isInteger(year)) {
      return;
    }

    this.reportYear.set(year);
    await this.loadYear();
  }

  protected async addExpense(expense: Expense): Promise<void> {
    await this.attempt('The expense could not be added.', async () => {
      await this.expensesService.add({
        ...expense,
        id: crypto.randomUUID(),
      });
    });
  }

  protected startEdit(expense: Expense): void {
    this.actionError.set(null);
    this.editing.set(expense);
    // On a phone the form is below the list, so bring it into view.
    document.querySelector('app-expense-form')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  protected cancelEdit(): void {
    this.editing.set(null);
  }

  protected async saveExpense(expense: Expense): Promise<void> {
    const saved = await this.attempt('The changes could not be saved.', async () => {
      await this.expensesService.update(expense);
    });

    // Keep the form open with the person's changes when saving failed.
    if (saved) {
      this.editing.set(null);
    }
  }

  protected async removeExpense(expense: Expense): Promise<void> {
    const removed = await this.attempt('The expense could not be deleted.', async () => {
      await this.expensesService.remove(expense.id);
    });

    // Deleting the expense that is open in the form closes the form.
    if (removed && this.editing()?.id === expense.id) {
      this.editing.set(null);
    }
  }

  protected async signOut(): Promise<void> {
    await this.session.signOut();
    await this.router.navigateByUrl('/sign-in');
  }

  /** Runs a change, reloads the month, and shows a short message instead of failing silently. */
  private async attempt(failureMessage: string, change: () => Promise<void>): Promise<boolean> {
    this.actionError.set(null);

    try {
      await change();
    } catch (error) {
      const reason = error instanceof Error && error.message ? ` ${error.message}` : '';
      this.actionError.set(`${failureMessage}${reason}`);
      return false;
    }

    await this.load();
    return true;
  }

  private async load(): Promise<void> {
    const year = this.year();
    const month = this.month();
    const expenses = await this.expensesService.expensesForMonth(year, month);
    this.expenses.set(expenses);
    this.totals.set(await this.expensesService.totalsForMonth(year, month));
    this.refreshInsight(year, month, expenses);

    if (this.view() === 'year') {
      await this.loadYear();
    }
  }

  private async loadYear(): Promise<void> {
    const year = this.reportYear();
    const [expenses, previous, years] = await Promise.all([
      this.expensesService.expensesForYear(year),
      this.expensesService.expensesForYear(year - 1),
      this.expensesService.yearsWithExpenses(),
    ]);

    // Ignore an answer that arrives after the person already picked another year.
    if (year === this.reportYear()) {
      this.yearExpenses.set(expenses);
      this.previousYearExpenses.set(previous);
      this.yearsWithData.set(years);
    }
  }

  /** An insight failure must never block loading or adding expenses. */
  private refreshInsight(year: number, month: number, expenses: Expense[]): void {
    try {
      this.insight.set(this.insights.build(year, month, expenses));
      this.insightError.set(null);
    } catch {
      this.insight.set(null);
      this.insightError.set('The month insight could not be created.');
    }
  }
}
