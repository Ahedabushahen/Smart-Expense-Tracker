import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { limits } from '../limits/limits.js';
import { createUsageLimiter } from '../limits/usage-limiter.js';
import { signedIn, startApp } from '../testing/test-helpers.js';

let app;
afterEach(() => app?.close());

const fakeEmbedder = async (texts) => texts.map((text) => [text.length, 0, 1]);

function embed(body, headers = signedIn) {
  return fetch(`${app.url}/ai/embed`, { method: 'POST', headers, body: JSON.stringify(body) });
}

describe('POST /ai/embed', () => {
  it('returns one vector per text, in the same order', async () => {
    app = await startApp({ embedder: fakeEmbedder });

    const response = await embed({ texts: ['a', 'bbb', 'cc'] });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { embeddings: [[1, 0, 1], [3, 0, 1], [2, 0, 1]] });
  });

  it('tells the embedder whether the texts are documents or a query', async () => {
    const purposes = [];
    app = await startApp({ embedder: async (texts, purpose) => (purposes.push(purpose), texts.map(() => [1])) });

    await embed({ texts: ['a'] });
    await embed({ texts: ['a'], purpose: 'query' });
    await embed({ texts: ['a'], purpose: 'something else' });

    assert.deepEqual(purposes, ['document', 'query', 'document']);
  });

  it('refuses a request with no valid token', async () => {
    app = await startApp({ embedder: fakeEmbedder });

    assert.equal((await embed({ texts: ['a'] }, { 'Content-Type': 'application/json' })).status, 401);
  });

  it('rejects too many texts, too long texts, and bad shapes with 400', async () => {
    app = await startApp({ embedder: fakeEmbedder });

    for (const body of [
      { texts: Array.from({ length: limits.maxEmbedTexts + 1 }, () => 'a') },
      { texts: ['x'.repeat(limits.maxEmbedTextChars + 1)] },
      { texts: [] },
      { texts: ['ok', ''] },
      { texts: ['ok', 5] },
      { texts: 'hello' },
      {},
    ]) {
      const response = await embed(body);
      assert.equal(response.status, 400, JSON.stringify(body).slice(0, 60));
      assert.equal(typeof (await response.json()).error, 'string');
    }
  });

  it('accepts exactly the maximum', async () => {
    app = await startApp({ embedder: fakeEmbedder, usageLimiter: createUsageLimiter({ limits: { ...limits, embedTextsPerDay: 1000 } }) });

    const response = await embed({ texts: Array.from({ length: limits.maxEmbedTexts }, () => 'x'.repeat(limits.maxEmbedTextChars)) });

    assert.equal(response.status, 200);
  });

  it('answers 503 when no model is set up', async () => {
    app = await startApp({});

    assert.equal((await embed({ texts: ['a'] })).status, 503);
  });

  it('applies the per-minute limit and the daily cap on embedded texts', async () => {
    app = await startApp({
      embedder: fakeEmbedder,
      usageLimiter: createUsageLimiter({ limits: { ...limits, embedCallsPerMinute: 2, embedTextsPerDay: 5 } }),
    });

    assert.equal((await embed({ texts: ['a', 'b', 'c'] })).status, 200);
    const capped = await embed({ texts: ['a', 'b', 'c'] });
    assert.equal(capped.status, 429);
    assert.equal((await capped.json()).code, 'daily_cap');
    assert.equal((await embed({ texts: ['a'] })).status, 200);
    assert.equal((await embed({ texts: ['a'] })).status, 429);
  });

  it('does not store or log the texts', async () => {
    app = await startApp({ embedder: fakeEmbedder });

    await embed({ texts: ['my private receipt text'] });

    assert.ok(!app.logs.join('\n').includes('private'));
  });
});
