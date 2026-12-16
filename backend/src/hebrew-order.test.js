import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { extractPdfText } from './pdf-text.js';
import { repairHebrewOrder } from './hebrew-order.js';

describe('repairHebrewOrder', () => {
  it('flips scrambled receipt words back even when the line order is already right', () => {
    const text = 'קפה ארומה מ"בע\nפ.ח 514123456\nתאריך: 15/03/2026\nכ"סה לתשלום ₪ 30.50';

    assert.equal(
      repairHebrewOrder(text),
      'קפה ארומה בע"מ\nח.פ 514123456\nתאריך: 15/03/2026\nסה"כ לתשלום ₪ 30.50',
    );
  });

  it('leaves correctly written words alone', () => {
    const text = 'חברה בע"מ\nח.פ 514123456\nסה"כ 12.00';

    assert.equal(repairHebrewOrder(text), text);
  });

  it('puts a visual-order receipt back in reading order', () => {
    // Real output of the PDF reader for a Hebrew receipt made on a Mac.
    const visual = 'ארומה קפה\n15/03/2026 :תאריך\n30.50 ₪ לתשלום כ"סה';

    assert.equal(
      repairHebrewOrder(visual),
      'קפה ארומה\nתאריך: 15/03/2026\nסה"כ לתשלום ₪ 30.50',
    );
  });

  it('leaves text that is already in reading order alone', () => {
    const logical = 'קפה ארומה\nתאריך: 15/03/2026\nסה"כ לתשלום ₪ 30.50';

    assert.equal(repairHebrewOrder(logical), logical);
  });

  it('leaves English and numbers-only text alone', () => {
    const english = 'Cafe Aroma\nDate: 15/03/2026\nTotal 30.50';

    assert.equal(repairHebrewOrder(english), english);
    assert.equal(repairHebrewOrder(''), '');
  });

  it('leaves a Hebrew receipt with no signs of reordering alone', () => {
    const plain = 'קפה ארומה\nקפה גדול 12.00';

    assert.equal(repairHebrewOrder(plain), plain);
  });

  it('detects visual order from reversed phrases when there are no colons', () => {
    const visual = 'קפה בית ארומה\n30.50 לתשלום';

    // "בית קפה" (café) arrives as "קפה בית"; the phrase is the evidence.
    assert.equal(repairHebrewOrder(visual), 'ארומה בית קפה\nלתשלום 30.50');
  });

  it('only reorders the Hebrew lines, not English lines in the same document', () => {
    const mixed = 'Aroma\nארומה קפה\n15/03/2026 :תאריך\nTotal 30.50';
    const fixed = repairHebrewOrder(mixed).split('\n');

    assert.equal(fixed[0], 'Aroma');
    assert.equal(fixed[3], 'Total 30.50');
    assert.equal(fixed[2], 'תאריך: 15/03/2026');
  });
});

describe('Hebrew PDF text extraction', () => {
  const sample = '/tmp/ocr/heb.pdf';

  it('reads a real Hebrew PDF in reading order (skipped when the sample is missing)', async (context) => {
    if (!existsSync(sample)) {
      context.skip('No sample Hebrew PDF on this machine.');
      return;
    }

    const text = await extractPdfText(readFileSync(sample));

    assert.match(text, /תאריך: 15\/03\/2026/);
    assert.match(text, /30\.50/);
  });
});
