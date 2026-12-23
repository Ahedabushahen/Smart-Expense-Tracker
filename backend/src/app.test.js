import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from './app.js';
import { makePdf } from './pdf/pdf-fixture.js';

let server;
let baseUrl;

// A fake sign-in check: the token "good-token" belongs to the person "user-1".
const verifyToken = async (token) => {
  if (token !== 'good-token') {
    throw new Error('bad token');
  }
  return { uid: 'user-1' };
};
const signedIn = { Authorization: 'Bearer good-token' };

before(async () => {
  server = createApp({ verifyToken }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

describe('POST /ai/suggest-category', () => {
  function post(note) {
    return fetch(`${baseUrl}/ai/suggest-category`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...signedIn },
      body: JSON.stringify(note === undefined ? {} : { note }),
    });
  }

  it('suggests a category for a matching note', async () => {
    const response = await post('Coffee with Dana');
    const suggestion = await response.json();

    assert.equal(response.status, 200);
    assert.equal(suggestion.category, 'Food & Dining');
    assert.equal(suggestion.source, 'keywords');
    assert.equal(suggestion.options[0].category, 'Food & Dining');
  });

  it('returns up to three ranked options from the default categories', async () => {
    const suggestion = await (await post('pharmacy and coffee near the bus stop')).json();

    assert.equal(suggestion.options.length, 3);
    assert.deepEqual(
      suggestion.options.map((option) => option.category).sort(),
      ['Car & Transportation', 'Food & Dining', 'Health & Medical'],
    );
    assert.equal(suggestion.category, suggestion.options[0].category);
  });

  it('returns an empty category and no options for an unmatched note', async () => {
    const suggestion = await (await post('birthday present')).json();

    assert.equal(suggestion.category, '');
    assert.deepEqual(suggestion.options, []);
    assert.match(suggestion.message, /No category/);
  });

  it('rejects a body without a note', async () => {
    const response = await post(undefined);

    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /note/);
  });

  it('answers the browser preflight for the Angular dev server only', async () => {
    const allowed = await fetch(`${baseUrl}/ai/suggest-category`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:4200' },
    });
    const denied = await fetch(`${baseUrl}/ai/suggest-category`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://evil.example' },
    });

    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:4200');
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
  });

  it('sets security headers on API answers', async () => {
    const response = await post('Coffee');

    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(response.headers.get('x-powered-by'), null);
  });
});

describe('POST /ai/scan-pdf', () => {
  function upload(bytes, { name = 'receipt.pdf', type = 'application/pdf' } = {}) {
    const form = new FormData();
    if (bytes) {
      form.append('file', new Blob([bytes], { type }), name);
    }
    return fetch(`${baseUrl}/ai/scan-pdf`, { method: 'POST', body: form, headers: signedIn });
  }

  it('returns the text of a text-based PDF', async () => {
    const response = await upload(makePdf(['Cafe Aroma', 'Total 12.50']));
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.match(body.rawText, /Cafe Aroma/);
    assert.match(body.rawText, /Total 12\.50/);
  });

  it('rejects a request with no file', async () => {
    const response = await upload(undefined);

    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /PDF/);
  });

  it('rejects a file that is not a PDF', async () => {
    const response = await upload(Buffer.from('just some text'), {
      name: 'notes.txt',
      type: 'text/plain',
    });

    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /not a PDF/);
  });

  it('does not trust the content type alone', async () => {
    const response = await upload(Buffer.from('not really a pdf'), {
      name: 'fake.pdf',
      type: 'application/pdf',
    });

    assert.equal(response.status, 400);
  });

  it('returns empty text and a clear message for a PDF with no text layer', async () => {
    const response = await upload(makePdf([]));
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.rawText, '');
    assert.match(body.message, /no text/);
  });

  it('rejects a corrupt PDF without a stack trace', async () => {
    const response = await upload(Buffer.from('%PDF-1.4\nthis is garbage'));
    const body = await response.json();

    assert.equal(response.status, 422);
    assert.match(body.error, /could not be read/);
    assert.equal(JSON.stringify(body).includes('at '), false);
  });

  it('rejects a file over 5 MB', async () => {
    const big = Buffer.concat([makePdf(['Big']), Buffer.alloc(5 * 1024 * 1024 + 1)]);
    const response = await upload(big);

    assert.equal(response.status, 413);
    assert.match((await response.json()).error, /upload limit|5 MB/);
  });

  it('reads a PDF after Firebase has already consumed the request body', async () => {
    const app = createApp({ verifyToken });
    const server = createServer((request, response) => {
      const chunks = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        request.rawBody = Buffer.concat(chunks);
        app(request, response);
      });
    });
    server.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));

    try {
      const form = new FormData();
      form.append('file', new Blob([makePdf(['Cafe Aroma', 'Total 12.50'])], { type: 'application/pdf' }), 'receipt.pdf');
      const response = await fetch(`http://127.0.0.1:${server.address().port}/ai/scan-pdf`, {
        method: 'POST',
        body: form,
        headers: signedIn,
      });
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.match(body.rawText, /Cafe Aroma/);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe('POST /ai/scan-photo', () => {
  it('answers 503 when photo AI is not set up', async () => {
    const response = await fetch(`${baseUrl}/ai/scan-photo`, { method: 'POST', headers: signedIn });

    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'not_configured');
  });
});
