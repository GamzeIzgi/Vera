/**
 * Expo-web sign-in bridge. Renders an HTML page that posts
 * `{ type: 'AUTH_SUCCESS'|'AUTH_ERROR', jwt, user }` to window.parent;
 * AuthWebView.tsx listens for exactly that shape.
 *
 * The message carries the session token, so it is only posted to the origins
 * from getParentOrigins(). Never post it to '*': any site that frames this
 * page would receive the signed-in user's token. If you serve the Expo web
 * build from another domain, add that origin to BETTER_AUTH_TRUSTED_ORIGINS.
 */
import { auth } from '@/lib/auth';

const toOrigin = (value: string) => {
  try {
    return [new URL(value).origin];
  } catch (_error) {
    // A malformed entry can't name a parent frame; skip it.
    return [];
  }
};

const splitList = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

function getParentOrigins() {
  const candidates = [
    process.env.BETTER_AUTH_URL,
    process.env.APP_URL,
    ...splitList(process.env.BETTER_AUTH_TRUSTED_ORIGINS),
  ].filter((value): value is string => Boolean(value));
  return Array.from(new Set(candidates.flatMap(toOrigin)));
}

/** JSON that is safe inside an inline <script>: `<` can't close the tag. */
const toScriptJson = (value: unknown) =>
  JSON.stringify(value).replace(/</g, '\\u003c');

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });

  const payload =
    session?.user && session?.session
      ? {
          type: 'AUTH_SUCCESS',
          jwt: session.session.token,
          user: {
            id: session.user.id,
            email: session.user.email,
            name: session.user.name,
          },
        }
      : { type: 'AUTH_ERROR', error: 'Unauthorized' };

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Signing in…</title>
</head>
<body>
<script>
(function () {
  var data = ${toScriptJson(payload)};
  var origins = ${toScriptJson(getParentOrigins())};
  if (window.parent && window.parent !== window) {
    // A message whose target origin doesn't match the parent is dropped,
    // so only an allowed parent receives the token.
    origins.forEach(function (origin) {
      window.parent.postMessage(data, origin);
    });
  }
})();
</script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
