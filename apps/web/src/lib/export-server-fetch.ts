/** Resolve server URLs before Next.js validates or caches the request. */
export const exportFetch: typeof fetch = async (input, init) => {
  // Browser requests already resolve relative URLs and must never receive a server secret.
  if (typeof window !== 'undefined' || typeof input !== 'string' || !input.startsWith('/') || input.startsWith('//') || input.includes('\\')) {
    return globalThis.fetch(input, init);
  }
  const appURL = process.env.APP_URL;
  if (!appURL) throw new Error('Set APP_URL to this app’s URL before making relative server requests.');
  const base = new URL(appURL);
  if (base.protocol !== 'https:' && base.protocol !== 'http:') {
    throw new Error('APP_URL must be an http:// or https:// URL.');
  }
  const url = new URL(input, base);
  // URL parsing removes control characters; check the resolved origin too.
  if (url.origin !== base.origin) return globalThis.fetch(input, init);
  const integrationSecret = null;
  if (integrationSecret && url.pathname.startsWith('/integrations/')) {
    const headers = new Headers(init?.headers);
    if (!headers.has('authorization')) headers.set('authorization', 'Bearer ' + integrationSecret);
    return globalThis.fetch(url, { ...init, headers });
  }
  return globalThis.fetch(url, init);
};
