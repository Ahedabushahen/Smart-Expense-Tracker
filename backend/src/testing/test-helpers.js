import { createApp } from '../app.js';

/** A fake sign-in check: "good-token" is user-1, "other-token" is user-2. Anything else is refused. */
export async function verifyToken(token) {
  if (token === 'good-token') return { uid: 'user-1' };
  if (token === 'other-token') return { uid: 'user-2' };
  throw new Error('bad token');
}

export const signedIn = { Authorization: 'Bearer good-token', 'Content-Type': 'application/json' };

/** Starts the app on a free port. Returns `{ url, close, logs }`; `logs` holds what was logged. */
export async function startApp(options = {}) {
  const logs = [];
  const logger = { log: (line) => logs.push(line), warn: (line) => logs.push(line) };
  const server = createApp({ verifyToken, logger, ...options }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    logs,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export const hello = { role: 'user', text: 'hi' };
export const noTools = [];
