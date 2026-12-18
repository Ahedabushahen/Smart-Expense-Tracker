/** 2050 -> "20.50". The model reads amounts as plain decimal text; the app keeps whole minor units. */
export function toDecimalString(amountMinor: number): string {
  const sign = amountMinor < 0 ? '-' : '';
  const absolute = Math.abs(Math.round(amountMinor));
  const major = Math.floor(absolute / 100);
  const minor = String(absolute % 100).padStart(2, '0');

  return `${sign}${major}.${minor}`;
}
