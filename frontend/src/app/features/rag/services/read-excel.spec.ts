import writeExcelFile from 'write-excel-file/universal-single-thread';
import { ExcelReadError, readExcel } from './read-excel';

async function xlsx(
  rows: unknown[][],
  name = 'expenses.xlsx',
  sheet = 'March',
): Promise<File> {
  const blob = await writeExcelFile(rows as never, { sheet }).toBlob();
  return new File([blob], name);
}

const dateCell = (iso: string) => ({ value: new Date(iso), type: Date, format: 'yyyy-mm-dd' });

describe('readExcel', () => {
  it('writes one line per row with the header names attached to the values', async () => {
    const file = await xlsx([
      ['Date', 'Category', 'Amount'],
      [dateCell('2026-03-15T00:00:00.000Z'), 'Food', 12.5],
      [dateCell('2026-03-16T00:00:00.000Z'), 'Fuel', 200],
    ]);

    const result = await readExcel(file);

    expect(result.text).toBe(
      ['Sheet: March', 'Date: 2026-03-15, Category: Food, Amount: 12.5', 'Date: 2026-03-16, Category: Fuel, Amount: 200'].join('\n'),
    );
    expect(result.rows).toBe(2);
    expect(result.truncated).toBe(false);
  });

  it('puts each sheet name above its rows', async () => {
    const first = await xlsx([['Item', 'Price'], ['Milk', 6]], 'a.xlsx', 'January');

    expect((await readExcel(first)).text.startsWith('Sheet: January\nItem: Milk, Price: 6')).toBe(true);
  });

  it('skips empty cells and empty rows, and names a column that has no header', async () => {
    const file = await xlsx([['Item', null, 'Price'], ['Milk', 'organic', 6], [null, null, null], ['Bread', null, 9]]);

    expect((await readExcel(file)).text).toBe(
      ['Sheet: March', 'Item: Milk, Column 2: organic, Price: 6', 'Item: Bread, Price: 9'].join('\n'),
    );
  });

  it('keeps Hebrew text', async () => {
    const file = await xlsx([['קטגוריה', 'סכום'], ['אוכל', 45]]);

    expect((await readExcel(file)).text).toContain('קטגוריה: אוכל, סכום: 45');
  });

  it('rejects a file that is not .xlsx, with a clear message', async () => {
    await expect(readExcel(new File(['a,b'], 'data.csv'))).rejects.toThrow(/Only \.xlsx Excel files/);
    await expect(readExcel(new File(['x'], 'old.xls'))).rejects.toBeInstanceOf(ExcelReadError);
    await expect(readExcel(new File(['x'], 'photo.png', { type: 'image/png' }))).rejects.toThrow(/Only \.xlsx/);
  });

  it('accepts an upper-case extension', async () => {
    const file = await xlsx([['A'], ['1']], 'REPORT.XLSX');

    expect((await readExcel(file)).rows).toBe(1);
  });

  it('rejects a file that is too large without reading it', async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.xlsx');

    await expect(readExcel(big)).rejects.toThrow(/too large/);
  });

  it('rejects a damaged file with a clear message', async () => {
    await expect(readExcel(new File(['this is not a zip'], 'broken.xlsx'))).rejects.toThrow(/could not be read as an Excel file/);
  });

  it('cuts a very long sheet and says so', async () => {
    const rows = [['Number'], ...Array.from({ length: 700 }, (_, index) => [index + 1])];

    const result = await readExcel(await xlsx(rows));

    expect(result.rows).toBe(500);
    expect(result.truncated).toBe(true);
    expect(result.text).toContain('Number: 500');
    expect(result.text).not.toContain('Number: 501');
    expect(result.text).toContain('Only the first 500 rows were read');
  });

  it('counts the row limit across all sheets', async () => {
    const make = (name: string, count: number) => ({
      data: [['N'], ...Array.from({ length: count }, (_, index) => [index + 1])],
      sheet: name,
    });
    const blob = await writeExcelFile([make('One', 300), make('Two', 300)] as never).toBlob();

    const result = await readExcel(new File([blob], 'two.xlsx'));

    expect(result.rows).toBe(500);
    expect(result.truncated).toBe(true);
    expect(result.text).toContain('Sheet: One');
    expect(result.text).toContain('Sheet: Two');
  });

  it('returns empty text for a file with no data', async () => {
    const result = await readExcel(await xlsx([['Only', 'a header']]));

    expect(result.rows).toBe(0);
    expect(result.text).toBe('Sheet: March');
  });

  it('cuts one huge cell', async () => {
    const result = await readExcel(await xlsx([['Note'], ['x'.repeat(2000)]]));

    expect(result.text.length).toBeLessThan(400);
  });
});
