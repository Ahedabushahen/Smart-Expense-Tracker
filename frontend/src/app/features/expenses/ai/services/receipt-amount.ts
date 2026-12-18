// Everything that looks like a number but is not money is replaced by this mark before reading
// amounts, so "08/06/2026 ש"ח 25" can never be read as 2026.
const mask = '§';

const dateLike = /(?<!\d)\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}(?!\d)/g;
const timeLike = /(?<!\d)\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?/gi;
const percent = /\d+(?:[.,]\d+)?\s*%/g;
// Israeli phone numbers (054-1234567, 03-5551234) and long ids, card numbers, and tax-file numbers.
const phone = /(?<![\d.,])(?:\+?972[-\s]?|0)\d{1,2}[-\s]?\d{7}(?!\d)/g;
const longId = /(?<![\d.,])\d{7,}(?![\d.,])/g;

const currencySign =
  String.raw`(?:₪|\$|€|(?<![A-Za-z])(?:ILS|NIS|USD|EUR)(?![A-Za-z])|(?<![א-ת])(?:ש["”״']?ח|שקל(?:ים)?)(?![א-ת]))`;
// 1,234.50 or 1.234,50 is not supported on purpose. 12.50 and 12,50 are decimals; 1,234 is a thousand.
const number = String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;

// A sign before the number (₪25, ש"ח 25, ILS 25) is how Hebrew documents print it, so it is read first.
const signThenNumber = new RegExp(String.raw`${currencySign}\s*(${number})(?![\d.,])`, 'g');
const numberThenSign = new RegExp(String.raw`(?<![\d.,])(${number})\s*${currencySign}`, 'g');
const bareDecimal = /(?<![\d.,])(\d{1,3}(?:,\d{3})+\.\d{2}|\d+[.,]\d{2})(?![\d.,])/g;
const bareWhole = /(?<![\d.,])(\d{1,6})(?![\d.,])/g;

// "Total", "סה"כ" (also scrambled as כ"סה by PDFs that store Hebrew in visual order), "לתשלום", "סך הכל".
const totalWord = /\b(?:total|amount due|balance due|grand total|to pay)\b|סה["”״']?כ|כ["”״']?סה|לתשלום|סך הכל/i;
// A "total" of units, not money.
const countWord = /כמות|\bqty\b|quantity|\bitems?\b|\bunits?\b|פריטים|יחידות/i;
const taxWord = /\bvat\b|\btax\b|מע["”״']?מ/i;

const biggestAmountMinor = 100_000_000; // 1,000,000.00

/** The amount of the receipt in minor units (agorot / cents), or null when nothing reliable is found. */
export function readAmountMinor(text: string): number | null {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const everything: number[] = [];
  const onTotalLines: number[] = [];
  let lookOnNextLine = false;

  lines.forEach((line, index) => {
    if (line === '') {
      return;
    }

    const isTotal = totalWord.test(line) && !countWord.test(line);
    const { money, plain } = readLine(line);

    // "Total" alone on a line with the amount on the next line.
    const labelWasAbove = lookOnNextLine;
    lookOnNextLine = isTotal && money.length === 0 && plain.length === 0 && index + 1 < lines.length;

    if (isTotal) {
      // A bare number counts on a total line only when the line shows no marked amount.
      onTotalLines.push(...(money.length > 0 ? money : plain));
    } else if (labelWasAbove && money.length > 0 && !/[A-Za-z\u05D0-\u05EA]{3,}/.test(withoutSigns(line))) {
      onTotalLines.push(...money);
    }

    if (!taxWord.test(line) || isTotal) {
      everything.push(...money);
    }
  });

  const pool = onTotalLines.length > 0 ? onTotalLines : everything;
  return pool.length > 0 ? Math.max(...pool) : null;
}

/** Marked or decimal amounts ("money") and, separately, whole numbers left over ("plain"), both in minor units. */
function readLine(line: string): { money: number[]; plain: number[] } {
  const money: number[] = [];
  let rest = line.replace(dateLike, mask).replace(timeLike, mask).replace(percent, mask).replace(phone, mask).replace(longId, mask);

  for (const pattern of [signThenNumber, numberThenSign, bareDecimal]) {
    rest = rest.replace(pattern, (whole, amount: string) => {
      const minor = toMinor(amount);
      if (minor !== null) {
        money.push(minor);
      }
      return mask.repeat(Math.max(1, whole.length));
    });
  }

  const plain = [...rest.matchAll(bareWhole)]
    .map((match) => toMinor(match[1]))
    .filter((minor): minor is number => minor !== null);

  return { money, plain };
}

function withoutSigns(line: string): string {
  return line.replace(new RegExp(currencySign, 'g'), '');
}

function toMinor(text: string): number | null {
  let normalized = text;

  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(normalized)) {
    normalized = normalized.replace(/,/g, '');
  } else {
    normalized = normalized.replace(',', '.');
  }

  const [major, fraction = ''] = normalized.split('.');
  const minor = Number(major) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));

  return Number.isSafeInteger(minor) && minor > 0 && minor <= biggestAmountMinor ? minor : null;
}
