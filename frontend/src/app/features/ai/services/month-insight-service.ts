import { Injectable } from '@angular/core';
import { formatCurrency } from '../../../shared/format-currency';
import { Expense } from '../../expenses/models/expense';
import { MonthInsight } from '../models/month-insight';

/** Builds a month summary with plain rules. A real model can return the same shape later. */
@Injectable({ providedIn: 'root' })
export class MonthInsightService {
  build(year: number, month: number, expenses: Expense[]): MonthInsight {
    const label = monthLabel(year, month);

    if (expenses.length === 0) {
      return {
        year,
        month,
        headline: `Nothing to review for ${label}`,
        summary: 'You have no expenses this month.',
        topCategory: '',
        source: 'rules',
      };
    }

    const totalsByCurrency = sumBy(expenses, (expense) => expense.currency);
    const primaryCurrency = currencyWithMostExpenses(expenses);
    const primaryExpenses = expenses.filter((expense) => expense.currency === primaryCurrency);
    const topCategory = largestKey(sumBy(primaryExpenses, (expense) => expense.category));

    const count = expenses.length;
    const countText = `${count} ${count === 1 ? 'expense' : 'expenses'}`;
    const totalsText = [...totalsByCurrency.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([currency, amountMinor]) => `${currency} ${formatCurrency(amountMinor, currency)}`)
      .join(' and ');

    const parts = [`You recorded ${countText} in ${label}, totaling ${totalsText}.`];
    parts.push(
      totalsByCurrency.size > 1
        ? `Your biggest category in ${primaryCurrency} was ${topCategory}. Currencies are not added together.`
        : `Your biggest category was ${topCategory}.`,
    );

    return {
      year,
      month,
      headline: `${topCategory} led your spending in ${label}`,
      summary: parts.join(' '),
      topCategory,
      source: 'rules',
    };
  }
}

function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
}

function sumBy(expenses: Expense[], key: (expense: Expense) => string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const expense of expenses) {
    totals.set(key(expense), (totals.get(key(expense)) ?? 0) + expense.amountMinor);
  }
  return totals;
}

function currencyWithMostExpenses(expenses: Expense[]): string {
  const counts = new Map<string, number>();
  for (const expense of expenses) {
    counts.set(expense.currency, (counts.get(expense.currency) ?? 0) + 1);
  }

  return [...counts.entries()].sort(
    ([leftCurrency, leftCount], [rightCurrency, rightCount]) =>
      rightCount - leftCount || leftCurrency.localeCompare(rightCurrency),
  )[0][0];
}

function largestKey(totals: Map<string, number>): string {
  return [...totals.entries()].sort(
    ([leftKey, leftTotal], [rightKey, rightTotal]) =>
      rightTotal - leftTotal || leftKey.localeCompare(rightKey),
  )[0][0];
}
