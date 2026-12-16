import { ReceiptScanResult } from '../models/receipt-scan-result';
import { AiSuggestionService } from './ai-suggestion-service';
import { readReceiptBrand } from './receipt-brand';
import { readReceiptDate } from './receipt-date';

// 12.50 or 1,234.50. Dates such as 15.03.2026 are not amounts, so a match cannot touch another dot or digit.
const decimalAmount = /(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?![\d.])/g;
// Whole amounts are only trusted next to a currency sign or code: $12, 12 ILS.
const signBeforeAmount = /(?:₪|\$)\s*(\d+)(?![\d.,])/g;
const signAfterAmount = /(?<![\d.,])(\d+)\s*(?:₪|\$|ILS|USD|NIS|ש["”״']?ח(?![א-ת]))/g;
// English total words, and Hebrew ones: סה"כ (total, with any quote mark, also scrambled as כ"סה by
// some PDFs that store Hebrew in visual order), לתשלום (to pay), סך הכל (sum total).
const totalLine = /\b(?:total|amount due|balance due|grand total)\b|סה["”״']?כ|כ["”״']?סה|לתשלום|סך הכל/i;

// ₪, ILS, NIS, and Hebrew ש"ח / שקל. The Hebrew ones must not sit inside a longer word (שחור).
const shekelMarks = /₪|\b(?:ILS|NIS)\b|(?<![א-ת])(?:ש["”״']?ח|שקל(?:ים)?)(?![א-ת])/i;
const dollarMarks = /\$|\bUSD\b/i;

/** Reads a receipt's text with simple rules. Missing fields stay null or empty instead of being guessed. */
export class ReceiptScanService {
  constructor(private readonly suggestions?: AiSuggestionService) {}

  async scan(rawText: string, source = 'fake-ocr'): Promise<ReceiptScanResult> {
    const note = readReceiptBrand(rawText);

    return {
      amountMinor: readAmountMinor(rawText),
      currency: readCurrency(rawText),
      category: await this.readCategory(note),
      note,
      spentOn: readReceiptDate(rawText),
      rawText,
      source,
    };
  }

  private async readCategory(note: string): Promise<string> {
    if (!this.suggestions || this.suggestions.validate(note).length > 0) {
      return '';
    }

    try {
      return (await this.suggestions.suggest(note)).category;
    } catch {
      return '';
    }
  }
}

function readAmountMinor(text: string): number | null {
  const all: number[] = [];
  const onTotalLines: number[] = [];

  for (const line of text.split(/\r?\n/)) {
    const amounts = amountsInLine(line);
    all.push(...amounts);
    if (totalLine.test(line)) {
      onTotalLines.push(...amounts);
    }
  }

  const pool = onTotalLines.length > 0 ? onTotalLines : all;
  return pool.length > 0 ? Math.max(...pool) : null;
}

function amountsInLine(line: string): number[] {
  const amounts: number[] = [];

  for (const match of line.matchAll(decimalAmount)) {
    amounts.push(Number(match[1].replace(/,/g, '')) * 100 + Number(match[2]));
  }

  for (const pattern of [signBeforeAmount, signAfterAmount]) {
    for (const match of line.matchAll(pattern)) {
      amounts.push(Number(match[1]) * 100);
    }
  }

  return amounts.filter((amount) => Number.isSafeInteger(amount) && amount > 0);
}

function readCurrency(text: string): string {
  const shekel = shekelMarks.test(text);
  const dollar = dollarMarks.test(text);

  if (shekel && !dollar) {
    return 'ILS';
  }

  if (dollar && !shekel) {
    return 'USD';
  }

  return '';
}
