import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Expense } from '../../../expenses/models/expense';
import { formatCurrency } from '../../../../shared/format-currency';
import { buildPdfExport, noExpensesPdfText, pdfMimeType } from './pdf-export';

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: 'a',
    amountMinor: 1000,
    currency: 'USD',
    category: 'Food',
    place: '',
    note: '',
    spentOn: '2026-03-10',
    ...overrides,
  };
}

/** The PDF as text. Standard-font text is stored readably, because the file is written uncompressed. */
function readPdf(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replaceAll('\\(', '(').replaceAll('\\)', ')'));
    reader.onerror = () => reject(reader.error);
    reader.readAsBinaryString(blob);
  });
}

function pageCount(pdf: string): number {
  return (pdf.match(/\/Type \/Page(?!s)/g) ?? []).length;
}

/** The real font file that ships with the app. It is found from the project folder, wherever the tests are started from. */
function realFontBase64(): string {
  let folder = process.cwd();
  while (!existsSync(join(folder, 'angular.json')) && dirname(folder) !== folder) {
    folder = dirname(folder);
  }

  return readFileSync(join(folder, 'public/fonts/DejaVuSans-subset.ttf')).toString('base64');
}

describe('buildPdfExport', () => {
  it('makes a PDF with the month title, the table, and the totals', async () => {
    const blob = await buildPdfExport(2026, 3, [
      expense({ id: 'a', amountMinor: 2050, category: 'Fuel', note: 'Sonol' }),
      expense({ id: 'b', amountMinor: 1000, category: 'Food', note: 'Lunch' }),
    ]);
    const pdf = await readPdf(blob);

    expect(blob.type).toBe(pdfMimeType);
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf).toContain('Expense report - March 2026');
    expect(pdf).toContain('Sonol');
    expect(pdf).toContain('Lunch');
    expect(pdf).toContain('Totals');
    expect(pdf).toContain(`USD: ${formatCurrency(3050, 'USD')} (2 expenses)`);
    expect(pdf).toContain('By category');
    expect(pdf).toContain(`Fuel: ${formatCurrency(2050, 'USD')} (1)`);
  });

  it('continues a long list on more than one page', async () => {
    const many = Array.from({ length: 90 }, (_, index) =>
      expense({ id: `e${String(index).padStart(3, '0')}`, note: `Expense number ${index}` }),
    );
    const pdf = await readPdf(await buildPdfExport(2026, 3, many));

    expect(pageCount(pdf)).toBeGreaterThan(1);
    expect(pdf).toContain('Expense number 0');
    expect(pdf).toContain('Expense number 89');
    expect(pdf).toContain(`Page 1 of ${pageCount(pdf)}`);
    expect(pdf).toContain(`USD: ${formatCurrency(90000, 'USD')} (90 expenses)`);
  });

  it('writes a short PDF for an empty month', async () => {
    const pdf = await readPdf(await buildPdfExport(2026, 3, []));

    expect(pageCount(pdf)).toBe(1);
    expect(pdf).toContain('Expense report - March 2026');
    expect(pdf).toContain(noExpensesPdfText);
    expect(pdf).not.toContain('Totals');
  });

  it('keeps each currency on its own total line', async () => {
    const pdf = await readPdf(
      await buildPdfExport(2026, 3, [
        expense({ id: 'a', amountMinor: 1000, currency: 'USD' }),
        expense({ id: 'b', amountMinor: 2000, currency: 'CAD' }),
      ]),
    );

    expect(pdf).toContain(`CAD: ${formatCurrency(2000, 'CAD')} (1 expense)`);
    expect(pdf).toContain(`USD: ${formatCurrency(1000, 'USD')} (1 expense)`);
    expect(pdf).not.toContain(formatCurrency(3000, 'USD'));
    expect(pdf).not.toContain(formatCurrency(3000, 'CAD'));
  });

  it('does not load the extra font when the text is plain Latin', async () => {
    const loadFont = vi.fn(() => Promise.resolve(realFontBase64()));
    const pdf = await readPdf(await buildPdfExport(2026, 3, [expense({ note: 'Coffee' })], loadFont));

    expect(loadFont).not.toHaveBeenCalled();
    expect(pdf).toContain('/BaseFont /Helvetica');
  });

  it('loads and embeds a font when a note has Hebrew', async () => {
    const loadFont = vi.fn(() => Promise.resolve(realFontBase64()));
    const pdf = await readPdf(await buildPdfExport(2026, 3, [expense({ note: 'קפה עם חברים', category: 'אוכל' })], loadFont));

    expect(loadFont).toHaveBeenCalledOnce();
    expect(pdf).toContain('DejaVuSans');
    expect(pdf).toContain('/FontFile2');
  });

  it('does not break on a note with line breaks or control characters', async () => {
    const pdf = await readPdf(await buildPdfExport(2026, 3, [expense({ note: 'one\ntwo\u0000three' })]));

    expect(pdf).toContain('one two three');
  });
});
