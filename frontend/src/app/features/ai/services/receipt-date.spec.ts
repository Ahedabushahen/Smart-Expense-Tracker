import { readReceiptDate } from './receipt-date';

const today = new Date('2026-12-16T12:00:00Z');
const read = (text: string) => readReceiptDate(text, today);

describe('readReceiptDate', () => {
  it('reads numeric dates in the common day-first forms', () => {
    expect(read('Date: 15/03/2026')).toBe('2026-03-15');
    expect(read('15.03.2026')).toBe('2026-03-15');
    expect(read('15-03-2026')).toBe('2026-03-15');
    expect(read('5/3/2026')).toBe('2026-03-05');
  });

  it('reads year-first dates', () => {
    expect(read('2026-03-15')).toBe('2026-03-15');
    expect(read('2026/03/15 09:41')).toBe('2026-03-15');
    expect(read('2026.3.5')).toBe('2026-03-05');
  });

  it('reads two-digit years', () => {
    expect(read('15/03/26')).toBe('2026-03-15');
    expect(read('15.03.26  09:41')).toBe('2026-03-15');
  });

  it('treats a first number above 12 as the day and a second number above 12 as the day too', () => {
    expect(read('03/15/2026')).toBe('2026-03-15');
    expect(read('15/03/2026')).toBe('2026-03-15');
  });

  it('reads English month names', () => {
    expect(read('15 Mar 2026')).toBe('2026-03-15');
    expect(read('15 March 2026')).toBe('2026-03-15');
    expect(read('15th of March 2026')).toBe('2026-03-15');
    expect(read('March 15, 2026')).toBe('2026-03-15');
    expect(read('Mar 5 2026')).toBe('2026-03-05');
    expect(read('Sept 9, 2026')).toBe('2026-09-09');
  });

  it('reads Hebrew month names, with and without the ב prefix', () => {
    expect(read('15 במרץ 2026')).toBe('2026-03-15');
    expect(read('15 מרץ 2026')).toBe('2026-03-15');
    expect(read('3 בדצמבר 2026')).toBe('2026-12-03');
    expect(read('1 באוקטובר 2025')).toBe('2025-10-01');
  });

  it('prefers the labelled purchase date over other dates', () => {
    const text = 'Invoice\nDue date: 30/04/2026\nIssued 15/03/2026\nWarranty 01/01/2030';

    expect(read(text)).toBe('2026-03-15');
  });

  it('prefers a Hebrew date label and ignores an expiry date', () => {
    expect(read('תוקף: 01/12/2026\nתאריך: 15/03/2026')).toBe('2026-03-15');
    expect(read('פירעון 20/04/2026\nתאריך 15/03/2026')).toBe('2026-03-15');
  });

  it('takes the first date on the page when none is labelled', () => {
    expect(read('Shop\n15/03/2026 09:41\nPrinted 20/03/2026')).toBe('2026-03-15');
  });

  it('ignores dates that do not exist or are implausible', () => {
    expect(read('31/02/2026')).toBe('');
    expect(read('12/12/1999')).toBe('');
    expect(read('01/01/2040')).toBe('');
  });

  it('does not take amounts, times, or phone numbers for dates', () => {
    expect(read('Total 12.50')).toBe('');
    expect(read('Total 1,234.50')).toBe('');
    expect(read('09:41:07')).toBe('');
    expect(read('Tel 03-5551234')).toBe('');
    expect(read('Version 1.2.3')).toBe('');
  });

  it('finds a date in the middle of a messy line', () => {
    expect(read('*** CAFE AROMA *** 15/03/2026 #0042 09:41')).toBe('2026-03-15');
  });
});
