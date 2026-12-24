import { auth } from '../firebase';

/**
 * Fetch wrapper that attaches the current Firebase ID token when available.
 * Waits for Firebase Auth hydration so freshly opened popups still send a valid token.
 */
export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);

  if (!headers.has('Authorization')) {
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (user) {
        const token = await user.getIdToken();
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
      }
    } catch {
      // Let the server return 401 if token retrieval fails.
    }
  }

  return fetch(input, { ...init, headers });
}
