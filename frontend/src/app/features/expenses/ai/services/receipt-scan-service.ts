import { ReceiptScanResult } from '../models/receipt-scan-result';
import { AiSuggestionService } from './ai-suggestion-service';
import { readAmountMinor } from './receipt-amount';
import { readReceiptBrand } from './receipt-brand';
import { readReceiptDate } from './receipt-date';
import { normalizeReceiptText } from './receipt-text';

// ₪, ILS, NIS, and Hebrew ש"ח / שקל. The Hebrew ones must not sit inside a longer word (שחור).
const shekelMarks = /₪|\b(?:ILS|NIS)\b|(?<![א-ת])(?:ש["”״']?ח|שקל(?:ים)?)(?![א-ת])/i;
const dollarMarks = /\$|\bUSD\b/i;

/** Reads a receipt's text with simple rules. Missing fields stay null or empty instead of being guessed. */
export class ReceiptScanService {
  constructor(private readonly suggestions?: AiSuggestionService) {}

  async scan(rawText: string, source = 'fake-ocr'): Promise<ReceiptScanResult> {
    // Fields are read from a cleaned copy; the text the person sees stays exactly as it was read.
    const text = normalizeReceiptText(rawText);
    const place = readReceiptBrand(text);

    return {
      amountMinor: readAmountMinor(text),
      currency: readCurrency(text),
      category: await this.readCategory(place),
      place,
      note: '',
      spentOn: readReceiptDate(text),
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
