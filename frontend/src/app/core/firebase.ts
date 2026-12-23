import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
} from 'firebase/auth';
import { Firestore, connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBUXYAX8LLoD3_4AbnoVb7zoLftfC53Cfw',
  // Google accepts this helper address. The web.app helper is rejected.
  authDomain: 'smart-expense-tracker-ffe86.firebaseapp.com',
  projectId: 'smart-expense-tracker-ffe86',
  storageBucket: 'smart-expense-tracker-ffe86.firebasestorage.app',
  messagingSenderId: '790340764639',
  appId: '1:790340764639:web:2ccd93cf58abc183473a6a',
};

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth: Auth = createAuth(app);
export const firestore: Firestore = getFirestore(app);

let redirectFailure: unknown = null;

/**
 * Finishes a Google sign-in that left the page and came back.
 * The router waits for this so a returning visitor is not treated as signed out.
 */
export const authRedirectReady: Promise<void> = getRedirectResult(auth)
  .then(() => undefined)
  .catch((error: unknown) => {
    redirectFailure = error;
  });

export function takeAuthRedirectError(): unknown {
  const error = redirectFailure;
  redirectFailure = null;
  return error;
}

let firestoreEmulatorConnected = false;

/**
 * Auth stays on the live Firebase project so Google sign-in shows the real
 * Google account picker and consent screen.
 *
 * Firestore uses the local emulator only while the app is opened on this machine.
 * The live site reads and writes the real project.
 */
export function connectFirestoreEmulatorIfNeeded(): void {
  if (firestoreEmulatorConnected) {
    return;
  }

  const host = globalThis.location?.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    return;
  }

  connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
  firestoreEmulatorConnected = true;
}

connectFirestoreEmulatorIfNeeded();

function createAuth(firebaseApp: FirebaseApp): Auth {
  try {
    // Prefer durable storage, then the tab, then memory. Some in-app browsers
    // block IndexedDB, and sign-in must still work for the current visit.
    return initializeAuth(firebaseApp, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(firebaseApp);
  }
}
