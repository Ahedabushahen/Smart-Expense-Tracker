// Invisible direction marks that PDFs and OCR sprinkle around Hebrew text. They break number patterns.
const invisibleMarks = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const oddSpaces = /[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g;
const arabicIndicDigits = /[\u0660-\u0669]/g;
const extendedArabicDigits = /[\u06F0-\u06F9]/g;
// A price-looking word such as 3O.5O or 1O,OO: only letters O/o and digits around one decimal mark.
const priceWithLetterO = /(?<![A-Za-z\d])(?=[\dOo,.]*\d)[\dOo]+[.,][\dOo]{2}(?![A-Za-z\d])/g;

/**
 * Cleans receipt text before any field is read from it, so the rules can stay simple:
 * removes invisible direction marks, turns odd spaces and Arabic-Indic digits into normal ones,
 * and fixes the classic OCR slip of reading a zero as the letter O inside a price.
 * Line breaks are kept.
 */
export function normalizeReceiptText(text: string): string {
  return text
    .replace(invisibleMarks, '')
    .replace(oddSpaces, ' ')
    .replace(arabicIndicDigits, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(extendedArabicDigits, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(priceWithLetterO, (price) => price.replace(/[Oo]/g, '0'));
}
