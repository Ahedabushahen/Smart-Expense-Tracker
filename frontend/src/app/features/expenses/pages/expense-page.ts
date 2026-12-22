import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthSession } from '../../../core/auth-session';
import { ChatMemory } from '../../assistant/chat/chat-memory';
import { ChatRobot } from '../../assistant/chat/components/chat-robot';
import { MonthInsightPanel } from '../ai/components/month-insight-panel';
import { MonthInsight } from '../ai/models/month-insight';
import { MonthInsightService } from '../ai/services/month-insight-service';
import { IndexingService } from '../../assistant/documents/services/indexing-service';
import { ExpenseForm } from '../components/expense-form';
import { ExpenseList } from '../components/expense-list';
import { ExpenseTotals } from '../components/expense-totals';
import { MonthChoice, MonthPicker } from '../components/month-picker';
import { YearOverview } from '../components/year-overview';
import { Expense } from '../models/expense';
import { CurrencyTotal, ExpenseService } from '../services/expense-service';
import { Brand } from '../../../shared/brand';

@Component({
  selector: 'app-expense-page',
  imports: [Brand, ChatRobot, ExpenseForm, ExpenseList, ExpenseTotals, MonthInsightPanel, MonthPicker, RouterLink, YearOverview],
  templateUrl: './expense-page.html',
  styleUrl: './expense-page.css',
})
export class ExpensePage {
  private readonly expensesService = inject(ExpenseService);
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly chat = inject(ChatMemory);
  private readonly insights = inject(MonthInsightService);
  private readonly indexing = inject(IndexingService);
  private readonly queryParams = toSignal(inject(ActivatedRoute).queryParamMap);
  /** The receipt text of the expense being added or saved, handed over by the form just before it. */
  private pendingReceiptText = '';

  protected readonly year = signal(new Date().getFullYear());
  protected readonly month = signal(new Date().getMonth() + 1);
  protected readonly expenses = signal<Expense[]>([]);
  protected readonly totals = signal<CurrencyTotal[]>([]);
  protected readonly insight = signal<MonthInsight | null>(null);
  protected readonly insightError = signal<string | null>(null);
  protected readonly editing = signal<Expense | null>(null);
  protected readonly actionError = signal<string | null>(null);
  /** An expense to point out, opened from a chat answer's source (`/?expense=<id>`). */
  protected readonly highlightId = signal<string | null>(null);

  /** "month" shows one month's transactions, "year" shows charts for a whole year. */
  protected readonly view = signal<'month' | 'year'>('month');
  /** True when the person already started chatting in this visit. */
  protected readonly chatOpen = computed(() => this.chat.messages().length > 0);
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

    // A chat answer can link here with ?expense=<id>: show that expense's month and point at it.
    effect(() => {
      const id = this.queryParams()?.get('expense');
      if (id) {
        untracked(() => void this.showExpense(id));
      }
    });
  }

  protected rememberReceiptText(text: string): void {
    this.pendingReceiptText = text;
  }

  /** Shows the month the person chose, from the month picker or from a bar in the year charts. */
  protected async goToMonth(choice: MonthChoice): Promise<void> {
    this.highlightId.set(null);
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
    const receiptText = this.takeReceiptText();
    const added = { ...expense, id: crypto.randomUUID() };

    const saved = await this.attempt('The expense could not be added.', async () => {
      await this.expensesService.add(added);
    });

    // Making the expense searchable never makes saving wait or fail.
    if (saved) {
      void this.indexing.indexExpense(added, receiptText);
    }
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
    const receiptText = this.takeReceiptText();
    const saved = await this.attempt('The changes could not be saved.', async () => {
      await this.expensesService.update(expense);
    });

    // Keep the form open with the person's changes when saving failed.
    if (saved) {
      this.editing.set(null);
      void this.indexing.indexExpense(expense, receiptText);
    }
  }

  protected async removeExpense(expense: Expense): Promise<void> {
    const removed = await this.attempt('The expense could not be deleted.', async () => {
      await this.expensesService.remove(expense.id);
    });

    if (removed) {
      // Its notes and receipt text can no longer be found by the chat.
      void this.indexing.removeForExpense(expense.id);
    }

    // Deleting the expense that is open in the form closes the form.
    if (removed && this.editing()?.id === expense.id) {
      this.editing.set(null);
    }
  }

  /** Opens the month of one expense and points at it. */
  private async showExpense(id: string): Promise<void> {
    const expense = await this.expensesService.findById(id);
    if (!expense) {
      this.actionError.set('That expense could not be found. It may have been deleted.');
      return;
    }

    const [year, month] = expense.spentOn.split('-').map(Number);
    this.actionError.set(null);
    this.year.set(year);
    this.month.set(month);
    this.view.set('month');
    await this.load();

    this.highlightId.set(expense.id);
    // Wait for the list to be drawn, then bring the row into view.
    setTimeout(() => {
      document
        .querySelector(`[data-expense-id="${CSS.escape(expense.id)}"]`)
        ?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    });
  }

  /** The receipt text the form handed over for this save, as `undefined` when nothing was scanned. */
  private takeReceiptText(): string | undefined {
    const text = this.pendingReceiptText;
    this.pendingReceiptText = '';
    return text === '' ? undefined : text;
  }

  protected async signOut(): Promise<void> {
    this.chat.reset();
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
    // The person moved to another month while this one was loading: show only the newest choice.
    if (year !== this.year() || month !== this.month()) {
      return;
    }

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
