import { Expense } from '../models/expense';
import { expensesToCsv } from './expenses-csv';

function expense(overrides: Partial<Expense>): Expense {
  return {
    id: 'a',
    amountMinor: 1250,
    currency: 'ILS',
    category: 'Groceries',
    place: '',
    note: 'Milk',
    spentOn: '2026-03-05',
    ...overrides,
  };
}

describe('expensesToCsv', () => {
  it('writes a header and one line per expense, oldest first, with amounts in major units', () => {
    const csv = expensesToCsv([
      expense({
        id: 'b',
        spentOn: '2026-04-01',
        amountMinor: 5,
        place: '',
        note: 'Gum',
        category: 'Shopping',
        currency: 'USD',
      }),
      expense({ id: 'a' }),
    ]);

    expect(csv).toBe(
      'Date,Category,Place,Note,Amount,Currency\r\n' +
        '2026-03-05,Groceries,,Milk,12.50,ILS\r\n' +
        '2026-04-01,Shopping,,Gum,0.05,USD\r\n',
    );
  });

  it('quotes commas, quotes, and line breaks', () => {
    const csv = expensesToCsv([expense({ note: 'Milk, "organic"\nand bread' })]);

    expect(csv).toContain('"Milk, ""organic""\nand bread"');
  });

  it('keeps Hebrew text as it is', () => {
    expect(expensesToCsv([expense({ note: 'קפה ארומה', category: 'Food & Dining' })])).toContain(
      '2026-03-05,Food & Dining,,קפה ארומה,12.50,ILS',
    );
  });

  it('makes text that looks like a formula safe', () => {
    const csv = expensesToCsv([
      expense({ note: '=HYPERLINK("http://evil.example")' }),
      expense({ id: 'c', note: '-2+3' }),
    ]);

    expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"")"`);
    expect(csv).toContain(`'-2+3`);
    expect(expensesToCsv([expense({ note: ' =CMD()' })])).toContain(",' =CMD(),");
  });

  it('returns only the header for no expenses', () => {
    expect(expensesToCsv([])).toBe('Date,Category,Place,Note,Amount,Currency\r\n');
  });
});
