import type { CellObject, Row } from 'write-excel-file/universal-single-thread';
import { Expense } from '../../../expenses/models/expense';
import { toDecimalString } from '../../../../shared/decimal-amount';
import { buildMonthReport } from './month-report';

export const excelMimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const noExpensesText = 'No expenses this month';

/**
 * Builds an .xlsx file for one month, in the browser. No network and no database.
 * One row per expense: date, category, place, note, amount (a real number), currency (its own column).
 * At the bottom there is one total row per currency. Text is written as text, so a note that
 * starts with "=" is shown as is and never runs as a formula.
 */
export async function buildExcelExport(year: number, month: number, expenses: Expense[]): Promise<Blob> {
  const report = buildMonthReport(year, month, expenses);
  const { default: writeExcelFile } = await import('write-excel-file/universal-single-thread');

  const rows: Row[] = [['Date', 'Category', 'Place', 'Note', 'Amount', 'Currency'].map((name) => text(name, true))];

  if (report.rows.length === 0) {
    rows.push([text(noExpensesText)]);
  } else {
    for (const expense of report.rows) {
      rows.push([
        text(expense.spentOn),
        text(expense.category),
        text(expense.place),
        text(expense.note),
        amount(expense.amountMinor),
        text(expense.currency),
      ]);
    }

    rows.push([]);
    for (const total of report.totals) {
      rows.push([text('Total', true), null, null, null, amount(total.amountMinor, true), text(total.currency, true)]);
    }
  }

  return writeExcelFile(rows, {
    sheet: 'Expenses',
    columns: [{ width: 12 }, { width: 18 }, { width: 22 }, { width: 36 }, { width: 12 }, { width: 10 }],
  }).toBlob();
}

function text(value: string, bold = false): CellObject {
  return bold ? { value, type: String, fontWeight: 'bold' } : { value, type: String };
}

/** Minor units become a decimal number, for example 2050 becomes 20.5, shown with two decimals. */
function amount(amountMinor: number, bold = false): CellObject {
  const value = Number(toDecimalString(amountMinor));
  return bold
    ? { value, type: Number, format: '0.00', fontWeight: 'bold' }
    : { value, type: Number, format: '0.00' };
}
