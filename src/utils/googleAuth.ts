import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback to Firebase default persistence if storage is restricted
});

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory Drive OAuth access token cache — never stored in localStorage.
// The Firebase Auth user session itself stays persisted across page refreshes.
let cachedAccessToken: string | null = null;

export type AuthUser = User;

export function initAuth(
  onAuthState?: (user: User | null, accessToken: string | null) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      onAuthState?.(user, cachedAccessToken);
    } else {
      cachedAccessToken = null;
      onAuthState?.(null, null);
    }
  });
}

export async function googleSignIn(
  options?: { loginHint?: string | null }
): Promise<{ user: User; accessToken: string }> {
  const customParams: Record<string, string> = options?.loginHint
    ? { login_hint: options.loginHint }
    : { prompt: 'select_account' };
  provider.setCustomParameters(customParams);
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Google Drive permission. Please try signing in again.');
  }
  cachedAccessToken = credential.accessToken;
  return { user: result.user, accessToken: cachedAccessToken };
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedAccessToken(): void {
  cachedAccessToken = null;
}

export async function googleLogout(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export function describeGoogleAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked. Allow pop-ups for this site and try again.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before finishing.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Sign-in was interrupted. Please try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized for Google Sign-In yet. Add it in Firebase Authentication → Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is disabled in Firebase Authentication settings.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while signing in. Check your connection and try again.';
  }
  if (err instanceof Error && err.message.trim()) {
    return code ? `Sign-in failed (${code}).` : err.message.trim();
  }
  return 'Could not sign in with Google right now. Please try again.';
}
