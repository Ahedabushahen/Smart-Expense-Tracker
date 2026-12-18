import { readAmountMinor } from './receipt-amount';

describe('readAmountMinor', () => {
  it('never reads the year of a date as the amount', () => {
    expect(readAmountMinor('כרטיס אשראי\t6713\t08/06/2026\tש"ח 25')).toBe(2500);
    expect(readAmountMinor('15.03.2026 ₪ 40')).toBe(4000);
    expect(readAmountMinor('Paid 2026-03-15 USD 12.50')).toBe(1250);
  });

  it('reads the Hebrew order where the sign comes first', () => {
    expect(readAmountMinor('סה"כ\tש"ח 25')).toBe(2500);
    expect(readAmountMinor('סה"כ ש"ח 1,234.50')).toBe(123450);
    expect(readAmountMinor('₪25')).toBe(2500);
    expect(readAmountMinor('ILS 7.5')).toBe(750);
  });

  it('reads the order where the sign comes last', () => {
    expect(readAmountMinor('Total 25 ₪')).toBe(2500);
    expect(readAmountMinor('סה"כ 25 ש"ח')).toBe(2500);
    expect(readAmountMinor('12 USD')).toBe(1200);
  });

  it('reads decimals with a dot or a comma', () => {
    expect(readAmountMinor('Total 12.50')).toBe(1250);
    expect(readAmountMinor('סה"כ 12,50')).toBe(1250);
    expect(readAmountMinor('Total 1,234.50')).toBe(123450);
  });

  it('treats 1,234 as a thousand and 12,50 as a decimal', () => {
    expect(readAmountMinor('₪ 1,234')).toBe(123400);
    expect(readAmountMinor('₪ 12,50')).toBe(1250);
  });

  it('prefers a total line over larger numbers elsewhere', () => {
    expect(readAmountMinor('Item 99.00\nTotal 12.50')).toBe(1250);
  });

  it('uses a plain number on a total line when nothing there is marked', () => {
    expect(readAmountMinor('Item 3\nTotal 25')).toBe(2500);
    expect(readAmountMinor('סה"כ 25')).toBe(2500);
  });

  it('does not take a quantity total as money', () => {
    expect(readAmountMinor('סה"כ כמות 3\nסה"כ ש"ח 40')).toBe(4000);
    expect(readAmountMinor('Total items 3\nTotal 12.50')).toBe(1250);
  });

  it('finds the amount on the line after a lonely total label', () => {
    expect(readAmountMinor('Item 99.00\nTotal\n₪ 12.50')).toBe(1250);
  });

  it('ignores phone numbers, ids, times, and percentages', () => {
    expect(readAmountMinor('Tel 054-1234567\nח.פ 514123456\n09:41\nמע"מ 17%\nסה"כ ש"ח 25')).toBe(2500);
    expect(readAmountMinor('Order 12345678 ₪ 30')).toBe(3000);
  });

  it('does not read card or reference numbers next to a currency sign', () => {
    expect(readAmountMinor('6713 ש"ח 25')).toBe(2500);
  });

  it('falls back to the largest amount when no line says total', () => {
    expect(readAmountMinor('Shop\nItem 5.00\nItem 7.25')).toBe(725);
  });

  it('ignores tax-only lines in the fallback but keeps "total including VAT"', () => {
    expect(readAmountMinor('Item 100.00\nVAT 17.00')).toBe(10000);
    expect(readAmountMinor('Item 100.00\nTotal incl VAT 117.00')).toBe(11700);
  });

  it('returns null for text with no amount, or an absurd one', () => {
    expect(readAmountMinor('thanks for visiting')).toBeNull();
    expect(readAmountMinor('')).toBeNull();
    expect(readAmountMinor('Total ₪ 99,999,999.00')).toBeNull();
  });
});
