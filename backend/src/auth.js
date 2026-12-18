import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const firebaseProjectId = 'smart-expense-tracker-ffe86';

/**
 * Builds the function that checks a Firebase ID token and returns `{ uid }`.
 * The Firebase Admin SDK only needs the project id to do this: it checks the token's signature
 * against Google's public keys. No service-account key is used, and nothing in Firestore or Storage is read.
 */
export function createTokenVerifier({ projectId = firebaseProjectId } = {}) {
  const auth = getAuth(initializeApp({ projectId }, 'token-verifier'));

  return async function verifyToken(token) {
    const decoded = await auth.verifyIdToken(token);
    return { uid: decoded.uid };
  };
}

/**
 * Express middleware: only a signed-in person gets through.
 * The uid is attached as `request.uid`. A missing or bad token gets a short 401 and nothing else.
 */
export function requireSignIn(verifyToken) {
  return async function signInCheck(request, response, next) {
    const header = request.headers.authorization ?? '';
    const match = /^Bearer\s+(\S+)$/i.exec(header);

    if (!match) {
      response.status(401).json({ error: 'Sign in to use the assistant.' });
      return;
    }

    try {
      const verified = await verifyToken(match[1]);
      if (typeof verified?.uid !== 'string' || verified.uid === '') {
        throw new Error('no uid');
      }

      request.uid = verified.uid;
      next();
    } catch {
      response.status(401).json({ error: 'Your sign-in is not valid. Sign in again.' });
    }
  };
}
