import type { jsPDF } from 'jspdf';
import { Expense } from '../../../expenses/models/expense';
import { formatCurrency } from '../../../../shared/format-currency';
import { buildMonthReport, MonthReport } from './month-report';
import { alreadyVisual, createVisualOrder } from './visual-order';

export const pdfMimeType = 'application/pdf';

export const noExpensesPdfText = 'No expenses this month.';

/** Gives the bytes of a font as base64 text. Only used when the report has letters the standard fonts cannot draw. */
export type FontLoader = () => Promise<string>;

/** The small Latin and Hebrew font that ships with the app (a subset of DejaVu Sans). */
export const unicodeFontPath = 'fonts/DejaVuSans-subset.ttf';

/** Loads the font file from the app's own files. It is not a call to any other site. */
export async function loadUnicodeFont(): Promise<string> {
  const response = await fetch(unicodeFontPath);
  if (!response.ok) {
    throw new Error('The report font could not be loaded.');
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }

  return btoa(binary);
}

const page = { width: 595.28, height: 841.89, margin: 40 };
const lineHeight = 12;
const maxCategoryLines = 8;

/** Where each table column starts and how wide it is, in points. */
const columns = {
  date: { x: page.margin, width: 62 },
  category: { x: page.margin + 66, width: 92 },
  note: { x: page.margin + 162, width: 190 },
  amountRight: page.margin + 436,
  currency: { x: page.margin + 448, width: 60 },
};

/**
 * Builds a PDF report for one month, in the browser. No network and no database.
 * A title, a table of expenses, then totals per currency and a short category breakdown.
 * A long list continues on a new page. Currencies are never added together.
 */
export async function buildPdfExport(
  year: number,
  month: number,
  expenses: Expense[],
  loadFont: FontLoader = loadUnicodeFont,
): Promise<Blob> {
  const report = buildMonthReport(year, month, expenses);
  const { jsPDF: PdfDocument } = await import('jspdf');
  const doc = new PdfDocument({ unit: 'pt', format: 'a4', compress: false });

  const fontName = needsUnicodeFont(report) ? await registerUnicodeFont(doc, loadFont) : 'helvetica';
  const writer = new ReportWriter(doc, fontName, await createVisualOrder());

  writer.title(`Expense report - ${report.title}`);

  if (report.rows.length === 0) {
    writer.paragraph(noExpensesPdfText);
  } else {
    writer.paragraph(`${report.rows.length} ${report.rows.length === 1 ? 'expense' : 'expenses'}`);
    writer.table(report);
    writer.totals(report);
  }

  writer.pageNumbers();

  return doc.output('blob');
}

/** True when some text has letters outside the standard fonts, such as Hebrew or the shekel sign. */
function needsUnicodeFont(report: MonthReport): boolean {
  const texts = [
    ...report.rows.flatMap((expense) => [
      expense.category,
      expense.place,
      expense.note,
      expense.currency,
      formatCurrency(expense.amountMinor, expense.currency),
    ]),
    ...report.totals.map((total) => formatCurrency(total.amountMinor, total.currency)),
  ];

  return texts.map(clean).some((text) => /[^\u0020-\u007E\u00A0-\u00FF]/.test(text));
}

async function registerUnicodeFont(doc: jsPDF, loadFont: FontLoader): Promise<string> {
  const base64 = await loadFont();
  doc.addFileToVFS('DejaVuSans.ttf', base64);
  doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
  doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'bold');

  return 'DejaVuSans';
}

class ReportWriter {
  private y = page.margin;

  constructor(
    private readonly doc: jsPDF,
    private readonly fontName: string,
    private readonly toVisual: (line: string) => string,
  ) {}

  title(text: string): void {
    this.setFont('bold', 18);
    this.put(clean(text), page.margin, this.y + 14);
    this.y += 32;
  }

  paragraph(text: string): void {
    this.setFont('normal', 10);
    this.put(clean(text), page.margin, this.y + 8);
    this.y += 20;
  }

  table(report: MonthReport): void {
    this.tableHeader();

    for (const expense of report.rows) {
      this.setFont('normal', 9);
      const noteLines = this.wrap(placeAndNote(expense), columns.note.width);
      const categoryLines = this.wrap(expense.category, columns.category.width);
      const height = Math.max(noteLines.length, categoryLines.length, 1) * lineHeight + 4;

      if (this.y + height > page.height - page.margin - 20) {
        this.doc.addPage();
        this.y = page.margin;
        this.tableHeader();
        this.setFont('normal', 9);
      }

      const top = this.y + 9;
      this.put(expense.spentOn, columns.date.x, top);
      categoryLines.forEach((line, index) => this.put(line, columns.category.x, top + index * lineHeight));
      noteLines.forEach((line, index) => this.put(line, columns.note.x, top + index * lineHeight));
      this.put(clean(formatCurrency(expense.amountMinor, expense.currency)), columns.amountRight, top, {
        align: 'right',
      });
      this.put(clean(expense.currency), columns.currency.x, top);

      this.y += height;
    }
  }

  totals(report: MonthReport): void {
    this.skip(14);
    this.ensureSpace(80);
    this.setFont('bold', 12);
    this.put('Totals', page.margin, this.y + 10);
    this.y += 20;

    this.setFont('normal', 10);
    for (const total of report.totals) {
      this.line(
        `${total.currency}: ${formatCurrency(total.amountMinor, total.currency)} (${total.count} ${total.count === 1 ? 'expense' : 'expenses'})`,
      );
    }

    this.skip(10);
    this.ensureSpace(60);
    this.setFont('bold', 12);
    this.put('By category', page.margin, this.y + 10);
    this.y += 20;

    for (const currency of report.totals.map((total) => total.currency)) {
      const rows = report.categories.filter((row) => row.currency === currency);
      const shown = rows.slice(0, maxCategoryLines);
      const rest = rows.slice(maxCategoryLines);

      this.setFont('bold', 10);
      this.line(currency);
      this.setFont('normal', 10);
      for (const row of shown) {
        this.line(`${row.category}: ${formatCurrency(row.amountMinor, currency)} (${row.count})`, 14);
      }

      if (rest.length > 0) {
        const restMinor = rest.reduce((sum, row) => sum + row.amountMinor, 0);
        this.line(`${rest.length} more ${rest.length === 1 ? 'category' : 'categories'}: ${formatCurrency(restMinor, currency)}`, 14);
      }
    }
  }

  pageNumbers(): void {
    const count = this.doc.getNumberOfPages();
    this.setFont('normal', 8);

    for (let number = 1; number <= count; number += 1) {
      this.doc.setPage(number);
      this.put(`Page ${number} of ${count}`, page.width / 2, page.height - 24, { align: 'center' });
    }
  }

  private tableHeader(): void {
    this.setFont('bold', 9);
    const top = this.y + 9;
    this.put('Date', columns.date.x, top);
    this.put('Category', columns.category.x, top);
    this.put('Place / note', columns.note.x, top);
    this.put('Amount', columns.amountRight, top, { align: 'right' });
    this.put('Currency', columns.currency.x, top);
    this.doc.line(page.margin, this.y + 14, page.width - page.margin, this.y + 14);
    this.y += 20;
  }

  private line(text: string, indent = 0): void {
    this.ensureSpace(lineHeight + 2);
    this.put(clean(text), page.margin + indent, this.y + 9);
    this.y += lineHeight + 2;
  }

  private skip(space: number): void {
    this.y += space;
  }

  /** Starts a new page when less than `needed` points are left on this one. */
  private ensureSpace(needed: number): void {
    if (this.y + needed > page.height - page.margin - 20) {
      this.doc.addPage();
      this.y = page.margin;
    }
  }

  private wrap(text: string, width: number): string[] {
    const lines = this.doc.splitTextToSize(clean(text), width) as string[];
    return lines.length === 0 ? [''] : lines;
  }

  /** Draws one line of text, putting Hebrew into the order it appears on the page. */
  private put(text: string, x: number, y: number, options: { align?: 'right' | 'center' } = {}): void {
    this.doc.text(this.toVisual(text), x, y, { ...options, ...alreadyVisual });
  }

  private setFont(style: 'normal' | 'bold', size: number): void {
    this.doc.setFont(this.fontName, style);
    this.doc.setFontSize(size);
  }
}

/** Place and note on one line for the PDF table. */
function placeAndNote(expense: Expense): string {
  return [expense.place, expense.note].map((part) => part.trim()).filter(Boolean).join(' — ');
}

/** Removes control characters and line breaks, which a single PDF text line cannot hold. */
function clean(text: string): string {
  return text.replace(/[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, ' ').trim();
}
