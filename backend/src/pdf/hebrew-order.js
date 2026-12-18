import { keywordGroups } from '../suggest/keyword-data.js';

const hebrewLetter = /[\u05D0-\u05EA]/;

// Hebrew phrases with two or more words. In a PDF that stores Hebrew in visual order,
// the words of a phrase arrive in reverse order ("קפה בית" instead of "בית קפה").
const phrases = keywordGroups
  .flatMap((group) => group.keywords)
  .filter((word) => hebrewLetter.test(word) && word.includes(' '))
  .concat(['סך הכל', 'חשבונית מס', 'מע"מ כולל', 'סה"כ לתשלום']);

/**
 * Some PDFs (Word, browsers, many cash registers) store each line of Hebrew in visual order.
 * The text reader then returns a line like "15/03/2026 :תאריך" instead of "תאריך: 15/03/2026".
 * This puts such text back in reading order. It changes nothing unless the text itself shows the
 * signs of visual order, because other PDFs already store Hebrew in reading order.
 */
export function repairHebrewOrder(text) {
  const lines = text.split('\n');
  const hebrewLines = lines.filter((line) => hebrewLetter.test(line));

  if (hebrewLines.length === 0) {
    return text;
  }

  const ordered = looksVisualOrder(hebrewLines)
    ? lines.map((line) => (hebrewLetter.test(line) ? reverseWords(line) : line))
    : lines;

  return ordered.map(fixScrambledTokens).join('\n');
}

// Words with a quote mark or dot inside come out of some PDFs with their letters flipped around
// the mark, whatever the line order is. These are the common ones on Israeli receipts.
const scrambledTokens = [
  ['מ"בע', 'בע"מ'],
  ['מ"עמ', 'מע"מ'],
  ['כ"סה', 'סה"כ'],
  ['ח"ש', 'ש"ח'],
  ['פ.ח', 'ח.פ'],
  ['ז.ת', 'ת.ז'],
];

function fixScrambledTokens(line) {
  let fixed = line;

  for (const [scrambled, correct] of scrambledTokens) {
    const quoteVariants = scrambled.includes('"') ? ['"', '”', '״'] : [null];

    for (const quote of quoteVariants) {
      const form = quote ? scrambled.replace('"', quote) : scrambled;
      const target = quote ? correct.replace('"', quote) : correct;
      fixed = fixed.replaceAll(new RegExp(`(?<![\\u05D0-\\u05EA])${escape(form)}(?![\\u05D0-\\u05EA])`, 'g'), target);
    }
  }

  return fixed;
}

function escape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function looksVisualOrder(hebrewLines) {
  let visual = 0;
  let logical = 0;

  for (const line of hebrewLines) {
    // A label's colon comes after its word in reading order, and before it in visual order.
    if (/:\s?[\u05D0-\u05EA]/.test(line)) visual++;
    if (/[\u05D0-\u05EA]\s?:/.test(line)) logical++;

    // A "total" word scrambled by reordering the quote mark: כ"סה instead of סה"כ.
    if (/כ["”״']סה/.test(line)) visual++;
    if (/סה["”״']כ/.test(line)) logical++;

    for (const phrase of phrases) {
      const reversed = phrase.split(' ').reverse().join(' ');
      if (line.includes(reversed) && reversed !== phrase) visual++;
      if (line.includes(phrase)) logical++;
    }
  }

  return visual > logical;
}

function reverseWords(line) {
  return line
    .trim()
    .split(/\s+/)
    .reverse()
    // ":תאריך" becomes "תאריך:" once the line is back in reading order.
    .map((word) => word.replace(/^:([\u05D0-\u05EA]+)$/, '$1:'))
    .join(' ');
}
