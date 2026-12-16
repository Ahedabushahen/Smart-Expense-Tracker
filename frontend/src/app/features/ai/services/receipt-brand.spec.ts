import { readReceiptBrand } from './receipt-brand';

describe('readReceiptBrand', () => {
  it('takes the first line when it is the shop name', () => {
    expect(readReceiptBrand('Cafe Aroma\nDate 15/03/2026\nTotal 30.50')).toBe('Cafe Aroma');
    expect(readReceiptBrand('קפה ארומה\nתאריך: 15/03/2026')).toBe('קפה ארומה');
  });

  it('skips a website or email line instead of using it as the name', () => {
    expect(readReceiptBrand('www.aroma.co.il\nCafe Aroma\nTotal 30.50')).toBe('Cafe Aroma');
    expect(readReceiptBrand('https://shop.example.com/receipt/123\nSuper Pharm')).toBe('Super Pharm');
    expect(readReceiptBrand('info@aroma.co.il\nCafe Aroma')).toBe('Cafe Aroma');
  });

  it('removes a link from the end of a name line', () => {
    expect(readReceiptBrand('Cafe Aroma www.aroma.co.il\nTotal 30.50')).toBe('Cafe Aroma');
  });

  it('skips Invoice, Receipt, and Hebrew document headers', () => {
    expect(readReceiptBrand('Tax Invoice\nCafe Aroma')).toBe('Cafe Aroma');
    expect(readReceiptBrand('RECEIPT\nCopy\nCafe Aroma')).toBe('Cafe Aroma');
    expect(readReceiptBrand('חשבונית מס קבלה\nשופרסל דיל\nתאריך 15/03/2026')).toBe('שופרסל דיל');
    expect(readReceiptBrand('קבלה\nהעתק\nקפה ארומה')).toBe('קפה ארומה');
    expect(readReceiptBrand('חשבונית מס\nקפה ארומה')).toBe('קפה ארומה');
  });

  it('skips lines that are dates, times, phone numbers, or labelled fields', () => {
    const text = '15/03/2026 09:41\nTel: 03-5551234\nVAT 123456789\nסניף תל אביב\n';

    expect(readReceiptBrand(text)).toBe('סניף תל אביב');
    expect(readReceiptBrand('טל: 03-5551234\nח.פ 514123456\nקפה ארומה')).toBe('קפה ארומה');
    expect(readReceiptBrand('Date: 15/03/2026\nOrder #44\nCafe Aroma')).toBe('Cafe Aroma');
  });

  it('keeps the shop name and drops the date and number in the same line', () => {
    expect(readReceiptBrand('Shop 15.03.2026')).toBe('Shop');
    expect(readReceiptBrand('Cafe Aroma 054-1234567')).toBe('Cafe Aroma');
  });

  it('ignores symbol noise from OCR', () => {
    expect(readReceiptBrand('|--  .:\n~~ ** ~~\nCafe Aroma')).toBe('Cafe Aroma');
  });

  it('falls back to the website name when there is no usable line', () => {
    expect(readReceiptBrand('www.aroma.co.il\n15/03/2026\nTotal 30.50')).toBe('Aroma');
    expect(readReceiptBrand('https://www.superpharm.co.il/receipt\n123')).toBe('Superpharm');
  });

  it('does not use a mail provider, a date, or a price as the brand', () => {
    expect(readReceiptBrand('me@gmail.com\n15.03.2026\n12.50')).toBe('');
  });

  it('returns an empty string for empty text', () => {
    expect(readReceiptBrand('')).toBe('');
    expect(readReceiptBrand('  \n \n')).toBe('');
  });

  it('shortens a very long name', () => {
    expect(readReceiptBrand('A'.repeat(200)).length).toBe(80);
  });

  it('only looks at the top of the receipt', () => {
    const lines = [...Array(20).fill('12.50'), 'Footer Shop'].join('\n');

    expect(readReceiptBrand(lines)).toBe('');
  });

  it('never uses the customer ("לכבוד", "To:", "Bill to:") as the shop', () => {
    expect(readReceiptBrand('לכבוד:\nעהד אבו שאהין\nמאת:\nהמכללה האקדמית תל חי')).toBe('המכללה האקדמית תל חי');
    expect(readReceiptBrand('לכבוד:\nעהד אבו שאהין\nקפה ארומה\nתאריך 15/03/2026')).toBe('קפה ארומה');
    expect(readReceiptBrand('Bill to: John Smith\nCafe Aroma')).toBe('Cafe Aroma');
    expect(readReceiptBrand('To:\nJohn Smith\nCafe Aroma')).toBe('Cafe Aroma');
  });

  it('prefers the seller written after "From:" or "מאת:"', () => {
    expect(readReceiptBrand('Invoice 55\nBill to: John Smith\nFrom: Cafe Aroma Ltd\nTotal 30.50')).toBe('Cafe Aroma Ltd');
    expect(readReceiptBrand('מאת: קפה ארומה\nלכבוד: דני')).toBe('קפה ארומה');
    expect(readReceiptBrand('מאת\nקפה ארומה')).toBe('קפה ארומה');
  });

  it('still treats a shop called "To Go" or a line like "Total: 30" as normal text', () => {
    expect(readReceiptBrand('To Go Cafe\nTotal: 30')).toBe('To Go Cafe');
  });
});
