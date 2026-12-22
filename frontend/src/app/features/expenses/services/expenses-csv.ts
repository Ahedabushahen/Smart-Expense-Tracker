import { Expense } from '../models/expense';

const header = ['Date', 'Category', 'Place', 'Note', 'Amount', 'Currency'];

/**
 * Turns expenses into a CSV file's text that Excel, Numbers, and Google Sheets can open.
 * Oldest first. Text that starts with a formula character is made safe, so a note like
 * "=HYPERLINK(...)" cannot run when the file is opened in a spreadsheet.
 */
export function expensesToCsv(expenses: Expense[]): string {
  const rows = [...expenses]
    .sort(
      (left, right) => left.spentOn.localeCompare(right.spentOn) || left.id.localeCompare(right.id),
    )
    .map((expense) => [
      expense.spentOn,
      expense.category,
      expense.place,
      expense.note,
      (expense.amountMinor / 100).toFixed(2),
      expense.currency,
    ]);

  return [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

function cell(value: string): string {
  const visible = value.replace(/^[\s\u00a0]+/, '');
  const safe = /^[=+\-@]/.test(visible) || /^[\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
