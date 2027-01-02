/**
 * Sign in with Google (system sign-in sheet + heyvera.live) and Sign in with Apple
 * (native). Both end with the same { jwt, user } the email sign-in stores.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import * as WebBrowser from 'expo-web-browser';
import { useAuthStore, type User } from './store';
import { t, tServer, useLang } from '@/i18n';

const APP_URL = (process.env.EXPO_PUBLIC_APP_URL || 'https://heyvera.live').replace(/\/$/, '');
const RETURN_URL = 'heyvera://auth';

const ERROR_TEXT: Record<string, string> = {
  account_not_linked:
    'An account with this email already exists. Sign in with your email and password instead.',
  access_denied: 'Sign-in was cancelled.',
  no_session: 'Sign-in did not finish. Please try again.',
};

function randomState(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 40; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

async function finish(token: string) {
  const res = await fetch(`${APP_URL}/api/auth/get-session`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'omit',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.user) throw new Error(t('Sign-in did not finish. Please try again.'));
  const user: User = {
    id: data.user.id,
    email: data.user.email,
    name: data.user.name ?? '',
    image: data.user.image ?? '',
  };
  useAuthStore.getState().setAuth({ jwt: token, user });
}

/** Returns false when the user closed the sheet; throws with a readable message on errors. */
export async function signInWithGoogle(): Promise<boolean> {
  const state = randomState();
  const start = `${APP_URL}/account/mobile-social?provider=google&state=${state}`;
  const result = await WebBrowser.openAuthSessionAsync(start, RETURN_URL);
  if (result.type !== 'success' || !result.url) return false;
  const q = new URL(result.url).searchParams;
  if (q.get('state') !== state) throw new Error(t('Sign-in could not be verified. Please try again.'));
  const error = q.get('error');
  if (error) throw new Error(ERROR_TEXT[error] ? t(ERROR_TEXT[error]) : t('Sign-in failed ({error}).', { error }));
  const token = q.get('token');
  if (!token) throw new Error(t('Sign-in did not finish. Please try again.'));
  await finish(token);
  return true;
}

export const appleSignInAvailable = () => AppleAuthentication.isAvailableAsync().catch(() => false);

/** Returns false when the user cancelled; throws with a readable message on errors. */
export async function signInWithApple(): Promise<boolean> {
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
  } catch (e) {
    if ((e as { code?: string })?.code === 'ERR_REQUEST_CANCELED') return false;
    throw new Error(t('Sign in with Apple is not available right now.'));
  }
  if (!credential.identityToken) throw new Error(t('Apple did not return a sign-in token.'));
  const firstName = credential.fullName?.givenName ?? '';
  const lastName = credential.fullName?.familyName ?? '';
  const res = await fetch(`${APP_URL}/api/auth/sign-in/social`, {
    method: 'POST',
    // Origin: Better Auth checks it whenever a cookie travels along.
    headers: { 'Content-Type': 'application/json', Origin: APP_URL, 'x-vera-lang': useLang.getState().lang },
    credentials: 'omit',
    body: JSON.stringify({
      provider: 'apple',
      callbackURL: '/',
      idToken: {
        token: credential.identityToken,
        // Apple sends the name only the first time; Better Auth stores it then.
        ...(firstName || lastName
          ? { user: { name: { firstName, lastName }, email: credential.email ?? undefined } }
          : {}),
      },
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.token) {
    const code = data?.code ? String(data.code).toLowerCase() : '';
    throw new Error(tServer(ERROR_TEXT[code] ?? data?.message ?? 'Sign in with Apple failed. Please try again.'));
  }
  await finish(data.token);
  return true;
}
