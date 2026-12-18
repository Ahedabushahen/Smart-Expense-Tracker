import { auth } from './firebase';

/** Gives the signed-in person's Firebase ID token. The backend uses it to know who is asking. */
export type IdTokenProvider = () => Promise<string>;

export const firebaseIdToken: IdTokenProvider = async () => {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in to use the assistant.');
  }

  return user.getIdToken();
};

/** `Authorization: Bearer <token>` for a request to the backend. */
export async function bearerHeader(getToken: IdTokenProvider): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${await getToken()}` };
}
