import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBUXYAX8LLoD3_4AbnoVb7zoLftfC53Cfw',
  authDomain: 'smart-expense-tracker-ffe86.firebaseapp.com',
  projectId: 'smart-expense-tracker-ffe86',
  storageBucket: 'smart-expense-tracker-ffe86.firebasestorage.app',
  messagingSenderId: '790340764639',
  appId: '1:790340764639:web:2ccd93cf58abc183473a6a',
};

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth: Auth = getAuth(app);
export const firestore: Firestore = getFirestore(app);

let firestoreEmulatorConnected = false;

/**
 * Auth stays on the live Firebase project so Google sign-in shows the real
 * Google account picker and consent screen.
 *
 * Firestore still uses the local emulator during Stage 1 development.
 */
export function connectFirestoreEmulatorIfNeeded(): void {
  if (firestoreEmulatorConnected) {
    return;
  }

  connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
  firestoreEmulatorConnected = true;
}

connectFirestoreEmulatorIfNeeded();
