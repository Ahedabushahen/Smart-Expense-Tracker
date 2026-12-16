import { keywordGroups } from './keyword-data.js';

const maxOptions = 3;
// Hebrew words often start with a one-letter prefix: ב (in), ל (to), ה (the), ו (and), מ (from), ש, כ.
const hebrewPrefixes = ['', 'ב', 'ל', 'ה', 'ו', 'מ', 'ש', 'כ'];
const hasHebrew = /[\u0590-\u05FF]/;

/** Lower-cases and keeps only English letters, digits, and Hebrew letters, padded with spaces. */
export function normalizeNote(note) {
  const words = String(note)
    .toLowerCase()
    // Hebrew points, the geresh/gershayim marks, and quotes inside words are dropped, not split on.
    .replace(/[\u0591-\u05C7"'׳״”’]/g, '')
    .replace(/[^a-z0-9\u05D0-\u05EA]+/g, ' ')
    .trim();
  return ` ${words} `;
}

/** True when the keyword appears as a whole word (or whole words). Hebrew allows one prefix letter. */
export function matchesKeyword(text, keyword) {
  const prefixes = hasHebrew.test(keyword) ? hebrewPrefixes : [''];
  const inOrder = prefixes.some((prefix) => text.includes(` ${prefix}${keyword} `));

  // Some PDFs store Hebrew in visual order, so a phrase can arrive with its words reversed.
  const reversed = keyword.split(' ').reverse().join(' ');
  return inOrder || (hasHebrew.test(keyword) && reversed !== keyword && text.includes(` ${reversed} `));
}

/** Returns an AiSuggestion-shaped object with up to three ranked options for a note. */
export function suggestCategoryFromKeywords(note) {
  const text = normalizeNote(note);

  const matches = keywordGroups
    .map((group, order) => {
      const hits = group.keywords.filter((keyword) => matchesKeyword(text, keyword));
      return { category: group.category, hits, order };
    })
    .filter((match) => match.hits.length > 0)
    // Most keyword hits first; the list order breaks ties.
    .sort((a, b) => b.hits.length - a.hits.length || a.order - b.order)
    .slice(0, maxOptions);

  if (matches.length === 0) {
    return {
      category: '',
      confidence: 0.1,
      source: 'keywords',
      message: 'No category found for this note.',
      options: [],
    };
  }

  const options = matches.map((match, index) => ({
    category: match.category,
    confidence: index === 0 ? 0.7 : 0.4,
    message: `Matched the word "${match.hits[0]}".`,
  }));

  return { ...options[0], source: 'keywords', options };
}
