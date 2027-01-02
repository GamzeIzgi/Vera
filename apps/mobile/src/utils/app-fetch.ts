// Security: the bearer token is only attached to requests for the web app's
// own origin (see app-url.ts). Redirects rely on the platform fetch dropping
// the Authorization header on cross-origin hops; if you add a custom redirect
// handler, never re-attach the bearer token to the redirected request.
import { fetch as expoFetch } from 'expo/fetch';
import { resolveAppURL } from './app-url';
import { useLang } from '@/i18n';
import { useAuthStore } from './auth/store';

type FetchParams = Parameters<typeof expoFetch>;

const originalFetch = fetch;

const isFileOrStaticAssetURL = (url: string) =>
  url.startsWith('file://') ||
  url.startsWith('data:') ||
  /\.(wasm|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|otf|eot)(\?|$)/i.test(url);

const getRequestURL = (input: FetchParams[0]) => {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.href;
  }
  if (input instanceof Request) {
    return input.url;
  }
  return null;
};

const withAuthorization = (headersInit: HeadersInit | undefined) => {
  const headers = new Headers(headersInit ?? {});
  const jwt = useAuthStore.getState().auth?.jwt;
  if (jwt && !headers.has('authorization')) {
    headers.set('authorization', 'Bearer ' + jwt);
  }
  // The language of the emails (apps/web/src/lib/email-lang.ts).
  headers.set('x-vera-lang', useLang.getState().lang);
  return headers;
};

/**
 * Sends relative URLs (e.g. fetch('/api/todos')) to the web app at
 * EXPO_PUBLIC_APP_URL and attaches the signed-in user's bearer token to
 * requests for that origin only, so mobile code can call the web app's API
 * routes the same way the web app does.
 */
const appFetch = async (...args: FetchParams) => {
  const [input, init] = args;
  const appURL = process.env.EXPO_PUBLIC_APP_URL;
  const url = getRequestURL(input);
  if (!appURL || url === null) {
    return expoFetch(input, init);
  }
  if (!(input instanceof Request) && isFileOrStaticAssetURL(url)) {
    return originalFetch(url, init);
  }
  const appRequestURL = resolveAppURL(url, appURL);
  if (appRequestURL === null) {
    return expoFetch(input, init);
  }
  if (input instanceof Request) {
    // Only absolute same-origin requests can be re-created with their body
    // intact; relative Request objects pass through unchanged as before.
    if (appRequestURL !== url) {
      return expoFetch(input, init);
    }
    return expoFetch(new Request(input, { headers: withAuthorization(input.headers) }), init);
  }
  return expoFetch(appRequestURL, { ...init, headers: withAuthorization(init?.headers) });
};

export default appFetch;
