/**
 * Returns the absolute URL to request when "url" targets the web app at
 * "appURL", or null when it points anywhere else. Only same-origin requests
 * may carry the signed-in user's bearer token.
 */
export function resolveAppURL(url: string, appURL: string): string | null {
  let appOrigin: string;
  try {
    appOrigin = new URL(appURL).origin;
  } catch (_error) {
    return null;
  }
  if (url.startsWith('/')) {
    // "//host" and "/\host" are protocol-relative URLs to another origin.
    if (url.startsWith('//') || url.includes('\\')) {
      return null;
    }
    return appURL.replace(/\/$/, '') + url;
  }
  try {
    return new URL(url).origin === appOrigin ? url : null;
  } catch (_error) {
    return null;
  }
}
