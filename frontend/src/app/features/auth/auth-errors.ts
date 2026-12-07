import { FirebaseError } from 'firebase/app';

export function toAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/popup-blocked':
        return 'Your browser blocked the Google window. Open this app in Chrome, allow popups for localhost, then try again.';
      case 'auth/popup-closed-by-user':
        return 'The Google window was closed before sign-in finished. Please try again.';
      case 'auth/email-already-in-use':
        return 'That email already has an account. Sign in instead.';
      case 'auth/invalid-email':
        return 'Enter a valid email address.';
      case 'auth/weak-password':
        return 'Password must be at least 6 characters.';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Email or password is incorrect.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Wait a moment and try again.';
      default:
        return error.message;
    }
  }

  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
