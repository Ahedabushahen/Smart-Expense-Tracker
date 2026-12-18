import { AiSuggestion } from '../models/ai-suggestion';
import { AiSuggestionRepository } from './ai-suggestion-repository';
import { keywordGroups } from './keyword-groups';

const maxOptions = 3;
// Hebrew words often start with a one-letter prefix: ב (in), ל (to), ה (the), ו (and), מ (from), ש, כ.
const hebrewPrefixes = ['', 'ב', 'ל', 'ה', 'ו', 'מ', 'ש', 'כ'];
const hasHebrew = /[\u0590-\u05FF]/;

// The same normalizing and matching as backend/src/keyword-rules.js. Keep the two in step.
function normalize(note: string): string {
  const words = note
    .toLowerCase()
    // Hebrew points, the geresh/gershayim marks, and quotes inside words are dropped, not split on.
    .replace(/[\u0591-\u05C7"'׳״”’]/g, '')
    .replace(/[^a-z0-9\u05D0-\u05EA]+/g, ' ')
    .trim();
  return ` ${words} `;
}

function matchesKeyword(text: string, keyword: string): boolean {
  const prefixes = hasHebrew.test(keyword) ? hebrewPrefixes : [''];
  const inOrder = prefixes.some((prefix) => text.includes(` ${prefix}${keyword} `));

  // Some PDFs store Hebrew in visual order, so a phrase can arrive with its words reversed.
  const reversed = keyword.split(' ').reverse().join(' ');
  return inOrder || (hasHebrew.test(keyword) && reversed !== keyword && text.includes(` ${reversed} `));
}

export class FakeAiSuggestionRepository implements AiSuggestionRepository {
  async suggestCategory(note: string): Promise<AiSuggestion> {
    const text = normalize(note);

    const matches = keywordGroups
      .map((group, order) => ({
        category: group.category,
        hits: group.keywords.filter((keyword) => matchesKeyword(text, keyword)),
        order,
      }))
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
}
