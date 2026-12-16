import { Component, computed, input, output, signal } from '@angular/core';
import { formatCurrency } from '../../../shared/format-currency';
import { Expense } from '../models/expense';
import { expensesToCsv } from '../services/expenses-csv';
import { buildYearReport, compareYears, niceCeiling, topCategories } from '../services/year-report';
import { MonthChoice } from './month-picker';

const palette = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#a855f7', '#94a3b8'];
const visibleCategories = 6;
const otherLabel = 'Everything else';

@Component({
  selector: 'app-year-overview',
  templateUrl: './year-overview.html',
  styleUrl: './year-overview.css',
})
export class YearOverview {
  /** The expenses of the chosen year. Other years are ignored. */
  readonly expenses = input.required<Expense[]>();
  /** The expenses of the year before, used for the comparison. */
  readonly previousExpenses = input<Expense[]>([]);
  readonly year = input.required<number>();
  /** The years the person can choose from. */
  readonly years = input.required<number[]>();
  readonly yearChange = output<number>();
  readonly monthSelected = output<MonthChoice>();

  private readonly chosenCurrency = signal<string | undefined>(undefined);
  private readonly chosenCategory = signal<string | null>(null);
  protected readonly compare = signal(false);

  protected readonly report = computed(() =>
    buildYearReport(this.expenses(), this.year(), this.chosenCurrency()),
  );

  private readonly previousReport = computed(() =>
    buildYearReport(this.previousExpenses(), this.year() - 1, this.report().currency),
  );

  protected readonly comparison = computed(() =>
    compareYears(this.report(), this.previousReport()),
  );

  /** The category the bars are limited to, or null for all spending. */
  protected readonly focus = computed(() => {
    const category = this.chosenCategory();
    return category !== null &&
      this.report().categoryMonths.some((row) => row.category === category)
      ? category
      : null;
  });

  protected readonly monthNames = Array.from({ length: 12 }, (_, index) => ({
    short: monthName(index + 1, 'short'),
    long: monthName(index + 1, 'long'),
  }));

  private readonly monthAmounts = computed(() => {
    const focus = this.focus();
    return focus === null
      ? this.report().months.map((month) => month.amountMinor)
      : (this.report().categoryMonths.find((row) => row.category === focus)?.months ?? []);
  });

  private readonly previousAmounts = computed(() => {
    const comparison = this.comparison();
    if (!this.compare() || comparison === null) {
      return null;
    }

    const focus = this.focus();
    return focus === null
      ? comparison.previousMonths
      : (this.previousReport().categoryMonths.find((row) => row.category === focus)?.months ??
          new Array<number>(12).fill(0));
  });

  private readonly ceiling = computed(() =>
    niceCeiling(Math.max(0, ...this.monthAmounts(), ...(this.previousAmounts() ?? []))),
  );

  protected readonly gridlines = computed(() =>
    [4, 3, 2, 1, 0].map((step) => ({
      percent: (step / 4) * 100,
      label: this.compact((this.ceiling() * step) / 4),
    })),
  );

  protected readonly bars = computed(() => {
    const amounts = this.monthAmounts();
    const previous = this.previousAmounts();
    const peak = Math.max(0, ...amounts);

    return amounts.map((amountMinor, index) => ({
      month: index + 1,
      amountMinor,
      percent: (amountMinor / this.ceiling()) * 100,
      previousPercent: previous ? (previous[index] / this.ceiling()) * 100 : null,
      peak: amountMinor > 0 && amountMinor === peak,
      current: this.year() === new Date().getFullYear() && index + 1 === new Date().getMonth() + 1,
      description: this.describeBar(index + 1, amountMinor, previous?.[index]),
    }));
  });

  protected readonly slices = computed(() => {
    let start = 0;

    return topCategories(this.report().categories, visibleCategories, otherLabel).map(
      (category, index) => {
        const slice = {
          ...category,
          color: palette[index % palette.length],
          start,
          end: start + category.share * 100,
          selectable:
            category.category !== otherLabel ||
            this.report().categories.length <= visibleCategories,
        };
        start = slice.end;
        return slice;
      },
    );
  });

  protected readonly donut = computed(() => {
    const stops = this.slices().map((slice) => `${slice.color} ${slice.start}% ${slice.end}%`);
    return `conic-gradient(${stops.join(', ')})`;
  });

  protected readonly donutDescription = computed(() =>
    this.slices()
      .map((slice) => `${slice.category} ${Math.round(slice.share * 100)} percent`)
      .join(', '),
  );

  protected readonly yearOptions = computed(() => {
    const years = new Set([...this.years(), this.year()]);
    return [...years].sort((left, right) => right - left);
  });

  protected readonly peakName = computed(() => {
    const peak = this.report().peakMonth;
    return peak ? this.monthNames[peak.month - 1].long : '';
  });

  /** A change that rounds to 0% counts as "same", so it is not shown as a rise or a fall. */
  protected readonly trend = computed<'up' | 'down' | 'same'>(() => {
    const comparison = this.comparison();
    if (comparison === null || Math.round(comparison.changeRatio * 100) === 0) {
      return 'same';
    }

    return comparison.changeMinor > 0 ? 'up' : 'down';
  });

  /** Plain sentences about the year. Only facts that the data supports are included. */
  protected readonly highlights = computed(() => {
    const report = this.report();
    const comparison = this.comparison();
    const sentences: string[] = [];

    if (comparison !== null) {
      const percent = Math.round(Math.abs(comparison.changeRatio) * 100);
      const direction = this.trend();
      sentences.push(
        direction === 'same'
          ? `Your spending was about the same as in ${comparison.previousYear}.`
          : `You spent ${percent}% ${direction === 'up' ? 'more' : 'less'} than in ${comparison.previousYear}, ${this.money(Math.abs(comparison.changeMinor))} ${direction === 'up' ? 'higher' : 'lower'}.`,
      );
    }

    const top = report.categories[0];
    if (top) {
      sentences.push(
        `${top.category} was your biggest category: ${this.percent(top.share)} of everything you spent.`,
      );
    }

    if (report.perDayMinor > 0) {
      sentences.push(`On average you spent ${this.money(report.perDayMinor)} per day.`);
    }

    if (
      report.peakMonth &&
      report.quietestMonth &&
      report.peakMonth.month !== report.quietestMonth.month
    ) {
      sentences.push(
        `${this.monthNames[report.peakMonth.month - 1].long} cost the most and ${this.monthNames[report.quietestMonth.month - 1].long} the least, a difference of ${this.money(report.peakMonth.amountMinor - report.quietestMonth.amountMinor)}.`,
      );
    }

    return sentences;
  });

  protected readonly table = computed(() => {
    const rows = this.report().categoryMonths;
    const biggestCell = Math.max(0, ...rows.flatMap((row) => row.months));

    return {
      rows: rows.map((row) => ({
        ...row,
        cells: row.months.map((amountMinor) => ({
          amountMinor,
          heat: biggestCell === 0 ? 0 : (amountMinor / biggestCell) * 0.5,
        })),
      })),
      totals: this.report().months.map((month) => month.amountMinor),
    };
  });

  protected money(amountMinor: number): string {
    const currency = this.report().currency;
    return currency ? `${currency} ${formatCurrency(amountMinor, currency)}` : '';
  }

  /** A whole number for table cells, with a dot for months without spending. */
  protected whole(amountMinor: number): string {
    return amountMinor === 0
      ? '·'
      : new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(amountMinor / 100);
  }

  protected percent(share: number): string {
    return `${Math.round(share * 100)}%`;
  }

  protected signedPercent(ratio: number): string {
    const percent = Math.round(ratio * 100);
    return `${percent > 0 ? '+' : ''}${percent}%`;
  }

  protected selectYear(value: string): void {
    this.yearChange.emit(Number(value));
  }

  protected stepYear(direction: -1 | 1): void {
    this.yearChange.emit(this.year() + direction);
  }

  protected selectCurrency(value: string): void {
    this.chosenCurrency.set(value);
  }

  protected openMonth(month: number): void {
    this.monthSelected.emit({ year: this.year(), month });
  }

  /** Limits the bars to one category. Choosing the same category again shows everything. */
  protected toggleCategory(category: string): void {
    this.chosenCategory.update((current) => (current === category ? null : category));
  }

  protected clearCategory(): void {
    this.chosenCategory.set(null);
  }

  protected toggleCompare(checked: boolean): void {
    this.compare.set(checked);
  }

  protected exportCsv(): void {
    const csv = `\uFEFF${expensesToCsv(this.expenses())}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');

    link.href = url;
    link.download = `expenses-${this.year()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected print(): void {
    window.print();
  }

  private describeBar(month: number, amountMinor: number, previous: number | undefined): string {
    const focus = this.focus();
    const label = `${this.monthNames[month - 1].long} ${this.year()}${focus ? `, ${focus}` : ''}: ${this.money(amountMinor)}`;

    return previous === undefined
      ? label
      : `${label} (${this.year() - 1}: ${this.money(previous)})`;
  }

  private compact(amountMinor: number): string {
    const currency = this.report().currency || 'USD';

    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(amountMinor / 100);
    } catch {
      return String(amountMinor / 100);
    }
  }
}

function monthName(month: number, style: 'short' | 'long'): string {
  return new Intl.DateTimeFormat(undefined, { month: style }).format(new Date(2000, month - 1, 1));
}
