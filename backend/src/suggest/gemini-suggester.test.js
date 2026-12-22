import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { defaultCategories } from './categories.js';
import { createGeminiSuggester } from './gemini-suggester.js';
import { suggestCategoryFromKeywords } from './keyword-rules.js';

const silentLogger = { warn() {} };

function modelAnswer(answer) {
  return new Response(
    JSON.stringify({
      steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(answer) }] }],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

const oneOption = (category, confidence = 0.9, reason = 'Because.') => ({
  options: [{ category, confidence, reason }],
});

function suggester(fetchFunction) {
  return createGeminiSuggester({ apiKey: 'test-key', fetchFunction, logger: silentLogger });
}

describe('default categories', () => {
  it('has the 16 categories, ending with Other', () => {
    assert.equal(defaultCategories.length, 16);
    assert.equal(defaultCategories.at(-1), 'Other');
    assert.equal(new Set(defaultCategories).size, 16);
  });

  it('only suggests categories from the list when using keywords', () => {
    for (const note of ['coffee', 'bus', 'rent', 'netflix', 'hotel', 'haircut', 'invoice']) {
      for (const option of suggestCategoryFromKeywords(note).options) {
        assert.ok(defaultCategories.includes(option.category), option.category);
      }
    }
  });
});

describe('createGeminiSuggester', () => {
  it('maps up to three model options, best first, with source "model"', async () => {
    const suggestion = await suggester(() =>
      Promise.resolve(
        modelAnswer({
          options: [
            { category: 'Health & Medical', confidence: 0.9, reason: 'A pharmacy visit.' },
            { category: 'Personal Care', confidence: 0.4, reason: 'Could be cosmetics.' },
            { category: 'Shopping', confidence: 0.2, reason: 'Could be a shop.' },
            { category: 'Other', confidence: 0.1, reason: 'Fourth is dropped.' },
          ],
        }),
      ),
    )('Pharmacy Be');

    assert.equal(suggestion.category, 'Health & Medical');
    assert.equal(suggestion.source, 'model');
    assert.equal(suggestion.message, 'A pharmacy visit.');
    assert.deepEqual(
      suggestion.options.map((option) => option.category),
      ['Health & Medical', 'Personal Care', 'Shopping'],
    );
  });

  it('sends the key in a header, only the note in the body, and the 16 categories as the schema', async () => {
    let request;
    await suggester((url, init) => {
      request = { url, init };
      return Promise.resolve(modelAnswer(oneOption('Food & Dining')));
    })('  Coffee with Dana  ');

    const body = JSON.parse(request.init.body);
    const schema = body.response_format.schema.properties.options.items.properties.category;
    assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
    assert.equal(request.init.headers['x-goog-api-key'], 'test-key');
    assert.equal(body.model, 'gemini-4-hydrogen');
    assert.match(body.input, /Coffee with Dana/);
    assert.equal(body.response_format.mime_type, 'application/json');
    assert.deepEqual(schema.enum, defaultCategories);
    assert.equal(request.init.body.includes('test-key'), false);
  });

  it('ignores categories outside the list and repeated categories', async () => {
    const suggestion = await suggester(() =>
      Promise.resolve(
        modelAnswer({
          options: [
            { category: 'Pirates', confidence: 1, reason: 'x' },
            { category: 'Travel', confidence: 0.8, reason: 'Flight.' },
            { category: 'Travel', confidence: 0.7, reason: 'Again.' },
          ],
        }),
      ),
    )('flight to Rome');

    assert.deepEqual(
      suggestion.options.map((option) => option.category),
      ['Travel'],
    );
  });

  it('keeps confidence between 0 and 1', async () => {
    const suggestion = await suggester(() =>
      Promise.resolve(modelAnswer(oneOption('Groceries', 7))),
    )('milk');

    assert.equal(suggestion.confidence, 1);
  });

  it('truncates a very long note before sending it', async () => {
    let body;
    await suggester((_url, init) => {
      body = JSON.parse(init.body);
      return Promise.resolve(modelAnswer(oneOption('Other')));
    })('a'.repeat(5000));

    assert.ok(body.input.length < 900);
    assert.match(body.input, /<<<NOTE_DATA>>>/);
    assert.match(body.input, /<<<END_NOTE_DATA>>>/);
  });

  for (const [name, fetchFunction] of [
    ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
    ['an HTTP error', () => Promise.resolve(new Response('{}', { status: 429 }))],
    ['a response without text', () => Promise.resolve(new Response('{"steps":[]}', { status: 200 }))],
    [
      'text that is not JSON',
      () =>
        Promise.resolve(
          new Response(
            JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'hi' }] }] }),
            { status: 200 },
          ),
        ),
    ],
    ['only unknown categories', () => Promise.resolve(modelAnswer(oneOption('Pirates')))],
    ['no options', () => Promise.resolve(modelAnswer({ options: [] }))],
  ]) {
    it(`falls back to keywords after ${name}`, async () => {
      const suggestion = await suggester(fetchFunction)('Coffee with Dana');

      assert.equal(suggestion.category, 'Food & Dining');
      assert.equal(suggestion.source, 'keywords');
    });
  }

  it('uses keywords and never calls the network when there is no key', async () => {
    let called = false;
    const suggestion = await createGeminiSuggester({
      apiKey: '',
      fetchFunction: () => {
        called = true;
        return Promise.reject(new Error('should not be called'));
      },
    })('bus ticket');

    assert.equal(called, false);
    assert.equal(suggestion.category, 'Car & Transportation');
    assert.equal(suggestion.source, 'keywords');
  });

  it('does not put the key in the log when it falls back', async () => {
    const lines = [];
    await createGeminiSuggester({
      apiKey: 'super-secret-key',
      fetchFunction: () => Promise.resolve(new Response('{}', { status: 403 })),
      logger: { warn: (line) => lines.push(line) },
    })('lunch');

    assert.equal(lines.length, 1);
    assert.equal(lines[0].includes('super-secret-key'), false);
  });
});
