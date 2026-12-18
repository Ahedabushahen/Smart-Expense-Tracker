import { describe, expect, it } from 'vitest';
import readExcelFile from 'read-excel-file/universal-single-thread';
import { Expense } from '../../../expenses/models/expense';
import { buildExcelExport, excelMimeType, noExpensesText } from './excel-export';

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: 'a',
    amountMinor: 1000,
    currency: 'ILS',
    category: 'Food',
    place: '',
    note: '',
    spentOn: '2026-03-10',
    ...overrides,
  };
}

async function readRows(blob: Blob): Promise<unknown[][]> {
  const sheets = await readExcelFile(blob);
  return sheets[0].data as unknown[][];
}

describe('buildExcelExport', () => {
  it('makes an .xlsx file with a header, one row per expense, and a total per currency', async () => {
    const blob = await buildExcelExport(2026, 3, [
      expense({ id: 'b', spentOn: '2026-03-12', amountMinor: 2050, category: 'Fuel', note: 'Sonol' }),
      expense({ id: 'a', spentOn: '2026-03-02', amountMinor: 1000, category: 'Food', note: 'Lunch' }),
      expense({ id: 'c', spentOn: '2026-03-05', amountMinor: 500, currency: 'USD', category: 'Food' }),
    ]);

    expect(blob.type).toBe(excelMimeType);
    expect(await readRows(blob)).toEqual([
      ['Date', 'Category', 'Place', 'Note', 'Amount', 'Currency'],
      ['2026-03-02', 'Food', null, 'Lunch', 10, 'ILS'],
      ['2026-03-05', 'Food', null, null, 5, 'USD'],
      ['2026-03-12', 'Fuel', null, 'Sonol', 20.5, 'ILS'],
      [null, null, null, null, null, null],
      ['Total', null, null, null, 30.5, 'ILS'],
      ['Total', null, null, null, 5, 'USD'],
    ]);
  });

  it('keeps amounts as decimal numbers and currency in its own column', async () => {
    const rows = await readRows(await buildExcelExport(2026, 3, [expense({ amountMinor: 1999 })]));

    expect(rows[1][4]).toBe(19.99);
    expect(typeof rows[1][4]).toBe('number');
    expect(rows[1][5]).toBe('ILS');
  });

  it('never adds two currencies into one total', async () => {
    const rows = await readRows(
      await buildExcelExport(2026, 3, [
        expense({ id: '1', amountMinor: 1000, currency: 'ILS' }),
        expense({ id: '2', amountMinor: 1000, currency: 'EUR' }),
      ]),
    );

    expect(rows.filter((row) => row[0] === 'Total')).toEqual([
      ['Total', null, null, null, 10, 'EUR'],
      ['Total', null, null, null, 10, 'ILS'],
    ]);
  });

  it('writes an empty month as a header and a clear "no expenses" row', async () => {
    const rows = await readRows(await buildExcelExport(2026, 3, []));

    expect(rows).toEqual([
      ['Date', 'Category', 'Place', 'Note', 'Amount', 'Currency'],
      [noExpensesText, null, null, null, null, null],
    ]);
  });

  it('writes a note that looks like a formula as plain text', async () => {
    const rows = await readRows(
      await buildExcelExport(2026, 3, [expense({ note: '=HYPERLINK("http://evil.example","click")' })]),
    );

    expect(rows[1][3]).toBe('=HYPERLINK("http://evil.example","click")');
  });

  it('keeps Hebrew text', async () => {
    const rows = await readRows(await buildExcelExport(2026, 3, [expense({ note: 'סופר', category: 'אוכל' })]));

    expect(rows[1].slice(1, 4)).toEqual(['אוכל', null, 'סופר']);
  });
});
