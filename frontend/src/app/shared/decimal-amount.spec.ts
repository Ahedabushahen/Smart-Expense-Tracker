import { toDecimalString } from './decimal-amount';

describe('toDecimalString', () => {
  it('turns minor units into a decimal string', () => {
    expect(toDecimalString(2050)).toBe('20.50');
    expect(toDecimalString(5)).toBe('0.05');
    expect(toDecimalString(100)).toBe('1.00');
    expect(toDecimalString(0)).toBe('0.00');
    expect(toDecimalString(123456789)).toBe('1234567.89');
  });

  it('keeps the sign', () => {
    expect(toDecimalString(-250)).toBe('-2.50');
  });
});
