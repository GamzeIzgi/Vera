/**
 * The account pages send the visitor to `callbackUrl` from the query string
 * once they're done. Only a URL on this app is followed: anything else (a
 * `javascript:` URL, another site, `//host`) goes to `/` instead, so a
 * crafted link can't run script on this app or send the visitor elsewhere.
 * The value is resolved with the same URL parser the browser navigates with,
 * so tricks like `/\t/evil.example` or `/\evil.example` can't slip through.
 */
export function getSafeCallbackUrl({
  callbackUrl,
  origin,
}: {
  callbackUrl: string | null;
  origin: string;
}) {
  if (!callbackUrl) {
    return '/';
  }
  try {
    const url = new URL(callbackUrl, origin);
    return url.origin === origin ? url.pathname + url.search + url.hash : '/';
  } catch (_error) {
    return '/';
  }
}
