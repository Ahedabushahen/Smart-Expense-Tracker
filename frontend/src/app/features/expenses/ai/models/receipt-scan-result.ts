export interface ReceiptScanResult {
  /** Whole minor units (1250 means 12.50), or null when no amount was found. */
  amountMinor: number | null;
  /** A currency code such as ILS or USD, or an empty string when unknown. */
  currency: string;
  /** A suggested category, or an empty string when unknown. */
  category: string;
  /** Shop or seller name read from the receipt. Empty is allowed. */
  place: string;
  /** A short note. Empty is allowed; the place name is stored separately. */
  note: string;
  /** The day as YYYY-MM-DD, or an empty string when unknown. */
  spentOn: string;
  /** The text the scanner worked from. */
  rawText: string;
  /** How the result was made, such as fake-ocr or pdf-text. */
  source: string;
}
