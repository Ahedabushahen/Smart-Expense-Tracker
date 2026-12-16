import { normalizeReceiptText } from './receipt-text';

describe('normalizeReceiptText', () => {
  it('removes invisible direction marks that break number patterns', () => {
    expect(normalizeReceiptText('סה"כ\u200F ש"ח\u200E 25')).toBe('סה"כ ש"ח 25');
  });

  it('turns Arabic-Indic digits into normal digits', () => {
    expect(normalizeReceiptText('Total ٣٠.٥٠ and ۱۲')).toBe('Total 30.50 and 12');
  });

  it('turns odd spaces into normal ones and keeps line breaks', () => {
    expect(normalizeReceiptText('a\u00A0b\nc')).toBe('a b\nc');
  });

  it('fixes the letter O read instead of zero inside a price', () => {
    expect(normalizeReceiptText('Total 3O.5O')).toBe('Total 30.50');
    expect(normalizeReceiptText('1O,OO')).toBe('10,00');
  });

  it('does not touch normal words that contain O', () => {
    expect(normalizeReceiptText('Oct 12 Cafe Oro Total')).toBe('Oct 12 Cafe Oro Total');
    expect(normalizeReceiptText('Order O.K.')).toBe('Order O.K.');
  });
});
