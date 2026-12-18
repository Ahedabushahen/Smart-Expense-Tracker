const monthNumbers: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  ינואר: 1, פברואר: 2, מרץ: 3, מרס: 3, אפריל: 4, מאי: 5, יוני: 6, יולי: 7, אוגוסט: 8,
  ספטמבר: 9, אוקטובר: 10, נובמבר: 11, דצמבר: 12,
};

// 2026-03-15, 2026/03/15, 2026.03.15
const yearFirst = /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?![\d])/g;
// 15/03/2026, 15.03.26, 15-3-2026. It cannot touch another digit, dot, or comma (so not 12.50 or an IP).
const numeric = /(?<![\d.,/-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![\d]|[.,]\d)/g;
// 15 Mar 2026, 15th of March 2026, 15 במרץ 2026
const dayThenMonthName = /(?<!\d)(\d{1,2})(?:st|nd|rd|th)?[\s,.-]+(?:of\s+)?([A-Za-z\u05D0-\u05EA]{3,10})\.?,?\s+(\d{4})(?!\d)/g;
// March 15, 2026
const monthNameThenDay = /(?<![A-Za-z])([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/g;

// A line that names the date ("Date:", "תאריך") makes its date the one to trust.
const dateLabel = /\bdate\b|\bissued\b|תאריך|הונפק|הופק|נוצר|מועד/i;
// Other dates on a receipt are not the purchase date.
const otherDateLabel = /\bdue\b|\bexpir|\bvalid\b|\bvalidity\b|פירעון|תוקף|פג תוקף|עד לתאריך/i;

interface Candidate {
  index: number;
  value: string;
  score: number;
}

/**
 * Finds the purchase date in receipt text and returns it as YYYY-MM-DD, or '' when there is none.
 * Handles 2026-03-15, 15/03/2026, 15.03.26, "15 Mar 2026", "March 15, 2026", and Hebrew month names.
 * Dates that do not exist, or whose year is not plausible, are ignored.
 */
export function readReceiptDate(text: string, today = new Date()): string {
  const newestYear = today.getFullYear() + 1;
  const found: Candidate[] = [];

  const add = (index: number, year: number, month: number, day: number): void => {
    const value = toIsoDate(year, month, day);
    if (value === '' || year < 2000 || year > newestYear) {
      return;
    }

    found.push({ index, value, score: scoreFor(lineAt(text, index)) });
  };

  for (const match of text.matchAll(yearFirst)) {
    add(match.index, +match[1], +match[2], +match[3]);
  }

  for (const match of text.matchAll(numeric)) {
    let day = +match[1];
    let month = +match[2];
    // 03/15/2026 can only be month first, because there is no month 15.
    if (month > 12 && day <= 12) {
      [day, month] = [month, day];
    }

    add(match.index, expandYear(match[3]), month, day);
  }

  for (const match of text.matchAll(dayThenMonthName)) {
    const month = monthNumber(match[2]);
    if (month) {
      add(match.index, +match[3], month, +match[1]);
    }
  }

  for (const match of text.matchAll(monthNameThenDay)) {
    const month = monthNumber(match[1]);
    if (month) {
      add(match.index, +match[3], month, +match[2]);
    }
  }

  // Labelled dates first, other-purpose dates last, then the one that comes first on the page.
  found.sort((a, b) => b.score - a.score || a.index - b.index);
  return found[0]?.value ?? '';
}

function scoreFor(line: string): number {
  if (otherDateLabel.test(line)) {
    return -2;
  }

  return dateLabel.test(line) ? 2 : 0;
}

function lineAt(text: string, index: number): string {
  const start = text.lastIndexOf('\n', index - 1) + 1;
  const end = text.indexOf('\n', index);
  return text.slice(start, end === -1 ? undefined : end);
}

function expandYear(value: string): number {
  return value.length === 2 ? 2000 + Number(value) : Number(value);
}

function monthNumber(word: string): number | undefined {
  const lower = word.toLowerCase();
  // Hebrew attaches "in" to the month: במרץ is "in March".
  return monthNumbers[lower] ?? (lower.startsWith('ב') ? monthNumbers[lower.slice(1)] : undefined);
}

function toIsoDate(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;

  return isReal
    ? `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : '';
}
