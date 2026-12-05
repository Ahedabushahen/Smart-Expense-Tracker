import { formatCurrency } from './format-currency';

describe('formatCurrency', () => {
  it('shows 1250 ILS as a shekel amount with two decimal places', () => {
    const formatted = formatCurrency(1250, 'ILS');

    expect(formatted).toContain('12.50');
    expect(formatted).toMatch(/₪|ILS/);
    expect(formatted).not.toContain('1250');
  });

  it('shows 500 USD as a dollar amount with two decimal places', () => {
    const formatted = formatCurrency(500, 'USD');

    expect(formatted).toContain('5.00');
    expect(formatted).toContain('$');
  });

  it('shows 2050 ILS as 20.50', () => {
    const formatted = formatCurrency(2050, 'ILS');

    expect(formatted).toContain('20.50');
    expect(formatted).not.toContain('2050');
  });

  it('shows an unknown currency as digits plus the code', () => {
    expect(formatCurrency(1250, 'NOT-A-CURRENCY')).toBe('12.50 NOT-A-CURRENCY');
  });
});