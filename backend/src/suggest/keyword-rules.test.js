import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, it } from 'node:test';
import { generateKeywordFile, frontendKeywordFile, readFrontendKeywordFile } from '../../scripts/sync-keywords.js';
import { defaultCategories } from './categories.js';
import { keywordGroups } from './keyword-data.js';
import { suggestCategoryFromKeywords } from './keyword-rules.js';

describe('keyword data', () => {
  it('uses only the default categories, each at most once, with no empty keywords', () => {
    const seen = new Set();
    for (const group of keywordGroups) {
      assert.ok(defaultCategories.includes(group.category), group.category);
      assert.equal(seen.has(group.category), false, `${group.category} listed twice`);
      seen.add(group.category);
      assert.ok(group.keywords.length > 0);
      assert.ok(group.keywords.every((word) => word.trim() === word && word !== ''));
    }
  });

  it('has Hebrew keywords for every category except Other', () => {
    for (const group of keywordGroups) {
      assert.ok(
        group.keywords.some((word) => /[\u05D0-\u05EA]/.test(word)),
        `${group.category} has no Hebrew keyword`,
      );
    }
  });

  it('keeps the generated Angular copy in step (run "npm run sync-keywords" if this fails)', (context) => {
    if (!existsSync(frontendKeywordFile)) {
      context.skip('The frontend folder is not next to the backend.');
      return;
    }

    assert.equal(readFrontendKeywordFile(), generateKeywordFile());
  });
});

describe('Hebrew notes', () => {
  const category = (note) => suggestCategoryFromKeywords(note).category;

  it('suggests categories from Hebrew words', () => {
    assert.equal(category('קפה עם דנה'), 'Food & Dining');
    assert.equal(category('תשלום ארנונה'), 'Housing');
    assert.equal(category('בית מרקחת'), 'Health & Medical');
    assert.equal(category('כרטיס לקולנוע'), 'Entertainment & Leisure');
  });

  it('allows one prefix letter but not a longer word', () => {
    assert.equal(category('בקפה'), 'Food & Dining');
    assert.equal(category('לרופא'), 'Health & Medical');
    assert.equal(category('קפהוש'), '');
  });

  it('ignores quote marks inside Hebrew words and mixes with English', () => {
    assert.equal(category('קפוצ\'ינו וקפה'), 'Food & Dining');
    assert.equal(category('taxi ל"מוסך"').length > 0, true);
    assert.equal(category('uber ומונית'), 'Car & Transportation');
  });
});

describe('Hebrew PDFs in visual order', () => {
  it('matches a phrase whose words arrived reversed', () => {
    assert.equal(suggestCategoryFromKeywords('מרקחת בית').category, 'Health & Medical');
    assert.equal(suggestCategoryFromKeywords('צהריים ארוחת').category, 'Food & Dining');
  });
});
