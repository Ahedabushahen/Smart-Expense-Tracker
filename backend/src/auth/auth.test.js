import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { signedIn, startApp } from '../testing/test-helpers.js';

let app;

before(async () => {
  app = await startApp({
    chatModel: async () => ({ type: 'message', text: 'hello', usage: {} }),
    embedder: async (texts) => texts.map(() => []),
  });
});

after(() => app.close());

const routes = [
  ['/ai/suggest-category', JSON.stringify({ note: 'coffee' })],
  ['/ai/chat', JSON.stringify({ messages: [{ role: 'user', text: 'hi' }], tools: [] })],
  ['/ai/embed', JSON.stringify({ texts: ['hello'] })],
  ['/ai/scan-pdf', ''],
];

describe('sign-in check on every AI route', () => {
  for (const [path, body] of routes) {
    it(`${path} refuses a request with no token`, async () => {
      const response = await fetch(`${app.url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body || undefined });

      assert.equal(response.status, 401);
      assert.deepEqual(Object.keys(await response.json()), ['error']);
    });

    it(`${path} refuses a bad token`, async () => {
      const response = await fetch(`${app.url}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer nonsense' },
        body: body || undefined,
      });

      assert.equal(response.status, 401);
    });
  }

  it('refuses a token that is not in "Bearer <token>" form', async () => {
    for (const header of ['good-token', 'Basic good-token', 'Bearer', 'Bearer a b']) {
      const response = await fetch(`${app.url}/ai/suggest-category`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: header },
        body: JSON.stringify({ note: 'coffee' }),
      });

      assert.equal(response.status, 401, header);
    }
  });

  it('lets a valid token reach the route', async () => {
    const response = await fetch(`${app.url}/ai/suggest-category`, {
      method: 'POST',
      headers: signedIn,
      body: JSON.stringify({ note: 'coffee' }),
    });

    assert.equal(response.status, 200);
  });

  it('does not require a token for the browser preflight request', async () => {
    const response = await fetch(`${app.url}/ai/chat`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:4200' } });

    assert.equal(response.status, 204);
  });

  it('refuses everyone when no sign-in check was provided', async () => {
    const { createApp } = await import('../app.js');
    const server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));

    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/ai/suggest-category`, {
        method: 'POST',
        headers: signedIn,
        body: JSON.stringify({ note: 'coffee' }),
      });

      assert.equal(response.status, 401);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
