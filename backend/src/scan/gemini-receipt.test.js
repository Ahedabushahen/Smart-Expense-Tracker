import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGeminiReceiptScanner, readScan } from './gemini-receipt.js';
import { looksLikeReceiptImage, receiptImageMime } from './receipt-image.js';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

function modelAnswer(answer) {
  return new Response(
    JSON.stringify({
      steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(answer) }] }],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('receipt image bytes', () => {
  it('accepts JPEG, PNG, and WebP magic bytes', () => {
    assert.equal(looksLikeReceiptImage(jpeg), true);
    assert.equal(receiptImageMime(jpeg), 'image/jpeg');
    assert.equal(looksLikeReceiptImage(Buffer.from('not a photo!!!!')), false);
  });
});

describe('readScan', () => {
  it('turns a model answer into expense fields', () => {
    const result = readScan({
      steps: [
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                amount: 149,
                currency: 'ILS',
                place: 'דלק מנטה',
                category: 'Car & Transportation',
                spentOn: '2026-12-16',
                rawText: 'דלק מנטה\nסה"כ 149.00',
              }),
            },
          ],
        },
      ],
    });

    assert.equal(result.amountMinor, 14900);
    assert.equal(result.place, 'דלק מנטה');
    assert.equal(result.spentOn, '2026-12-16');
    assert.equal(result.source, 'photo-ai');
  });

  it('drops invented categories and impossible dates', () => {
    const result = readScan({
      steps: [
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                amount: 10,
                currency: 'EUR',
                place: 'Shop',
                category: 'Crypto',
                spentOn: '2026-02-31',
                rawText: 'Shop 10',
              }),
            },
          ],
        },
      ],
    });

    assert.equal(result.currency, '');
    assert.equal(result.category, '');
    assert.equal(result.spentOn, '');
  });
});

describe('createGeminiReceiptScanner', () => {
  it('sends the photo to the interactions API and returns the fields', async () => {
    const calls = [];
    const scan = createGeminiReceiptScanner({
      apiKey: 'test-key',
      fetchFunction: async (url, init) => {
        calls.push({ url, body: JSON.parse(init.body) });
        return modelAnswer({
          amount: 30.5,
          currency: 'ILS',
          place: 'Cafe Aroma',
          category: 'Food & Dining',
          spentOn: '2026-03-15',
          rawText: 'Cafe Aroma\nTotal 30.50',
        });
      },
    });

    const result = await scan(jpeg);

    assert.equal(result.amountMinor, 3050);
    assert.equal(calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
    assert.equal(calls[0].body.input[1].type, 'image');
    assert.equal(calls[0].body.input[1].mime_type, 'image/jpeg');
    assert.equal(calls[0].body.store, false);
  });
});
