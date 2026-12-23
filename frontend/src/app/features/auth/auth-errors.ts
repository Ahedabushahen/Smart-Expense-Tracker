import { FirebaseError } from 'firebase/app';

export function toAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/popup-blocked':
        return 'Your browser blocked the Google window. Try again, or sign in with email and password.';
      case 'auth/popup-closed-by-user':
        return 'The Google window was closed before sign-in finished. Please try again.';
      case 'auth/operation-not-supported-in-this-environment':
      case 'auth/web-storage-unsupported':
        return 'This browser cannot finish Google sign-in. Open the page in Safari or Chrome, or use email and password.';
      case 'auth/unauthorized-domain':
        return 'This address is not allowed to sign in. Open the app from its main website link.';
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
      case 'auth/network-request-failed':
        return 'The network blocked sign-in. Check the connection and try again.';
      default:
        return error.message;
    }
  }

  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
