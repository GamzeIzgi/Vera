/**
 * App code — preserve the public API and behavior described below.
 *
 * Shipped v2 better-auth configuration. The hooks.before middleware (backfills
 * `name` from email), bearer() plugin (mobile Authorization: Bearer flow),
 * trustedOrigins list, and socialProviders block are ALL load-bearing. A prior
 * AI removed the name backfill and broke every signup with [body.name]
 * validation errors. DO NOT simplify this config without understanding why each
 * piece is present.
 *
 *   Safe:   add user fields to `user.additionalFields`, tune session options.
 *   Unsafe: removing hooks.before, the bearer plugin, or trustedOrigins;
 *           changing cookie attributes (mobile iframes need sameSite:'none',
 *           which requires Secure, and browsers drop Secure cookies over
 *           plain http, so an http:// app URL gets Lax cookies instead);
 *           changing the database pool; hand-editing the
 *           socialProviders block (a provider turns on when its OAuth
 *           credential env vars are set).
 */
import { rememberEmailLang, requestLang } from '@/lib/email-lang';
import { getDatabasePool } from '@/lib/database';
import { argon2Verify } from 'argon2-wasm-edge';
import { betterAuth } from 'better-auth';
import { createAuthMiddleware } from 'better-auth/api';
import { verifyPassword } from 'better-auth/crypto';
import { bearer } from 'better-auth/plugins';
import { sendWelcomeEmail } from '@/lib/welcome-email';

const pool = getDatabasePool();

// Origins we accept auth requests from. Include every URL the app may be
// served under so better-auth's CSRF check doesn't reject legitimate requests
// as "Invalid origin". List extra domains in BETTER_AUTH_TRUSTED_ORIGINS
// (comma-separated), or sign-up on them returns INVALID_ORIGIN.
const trustedOrigins = Array.from(
  new Set(
    [
      process.env.BETTER_AUTH_URL,
      process.env.APP_URL,
      ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ].filter((v): v is string => Boolean(v))
  )
);

// Social providers turn on when their OAuth credential env vars are set. A provider with missing credentials is simply not registered, so the
// corresponding sign-in button never reaches a half-configured backend.
const socialProviders = {
  ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {}),
  ...(process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET
    ? {
        apple: {
          clientId: process.env.APPLE_CLIENT_ID,
          clientSecret: process.env.APPLE_CLIENT_SECRET,
          // Required to verify the identity token from native "Sign in with
          // Apple"; harmless when only web is used.
          ...(process.env.APPLE_APP_BUNDLE_IDENTIFIER
            ? {
                appBundleIdentifier: process.env.APPLE_APP_BUNDLE_IDENTIFIER,
              }
            : {}),
        },
      }
    : {}),
};

async function verifyCompatiblePassword({ hash, password }: { hash: string; password: string }) {
  if (hash.startsWith('$argon2')) {
    return argon2Verify({
      hash,
      password,
    });
  }

  return verifyPassword({
    hash,
    password,
  });
}

// SameSite=None (needed to sign in inside an iframe) requires Secure, and
// browsers drop Secure cookies over plain http (some allow them on
// localhost). Only an http:// auth URL switches to Lax without Secure.
const useSecureCookies =
  !(process.env.BETTER_AUTH_URL ?? process.env.APP_URL)?.startsWith('http://');

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.APP_URL,
  database: pool,
  trustedOrigins,
  socialProviders,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    password: {
      verify: verifyCompatiblePassword,
    },
  },
  hooks: {
    // better-auth's /sign-up/email schema requires `name`. Generated user apps
    // often collect only email+password, so backfill a name from the email
    // local-part to keep signup working without a visible name field.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/sign-up/email') return;
      const body = ctx.body as { email?: unknown; name?: unknown } | undefined;
      if (!body || typeof body.email !== 'string') return;
      if (typeof body.name === 'string' && body.name.trim().length > 0) return;
      const derived = body.email.split('@')[0];
      body.name = derived && derived.length > 0 ? derived : 'User';
    }),
  },
  // Added (v3.5): welcome email once a new account exists. Never blocks or breaks
  // sign-up: sendWelcomeEmail has a 5 s timeout and swallows its own errors.
  databaseHooks: {
    user: {
      create: {
        after: async (user, ctx) => {
          try {
            const lang = requestLang(ctx?.headers ?? ctx?.request?.headers);
            await rememberEmailLang(user.id, lang);
            await sendWelcomeEmail({ email: user.email, name: user.name }, lang);
          } catch (err) {
            console.error('[welcome-email]', err);
          }
        },
      },
    },
  },
  advanced: {
    useSecureCookies,
    cookiePrefix: 'better-auth',
    defaultCookieAttributes: {
      sameSite: useSecureCookies ? 'none' : 'lax', // Required for iframes
      secure: useSecureCookies,
      httpOnly: true,
      path: '/',
    },
    cookies: {
      sessionToken: {
        attributes: {
          sameSite: useSecureCookies ? 'none' : 'lax', // Required for iframes
          secure: useSecureCookies,
        },
      },
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60 * 24 * 7, // 7 days
    },
  },
  user: {
    additionalFields: {
      image: {
        type: 'string',
        required: false,
      },
    },
  },
  // Enable Authorization: Bearer <session-token> so mobile apps (which can't
  // carry cookies through a WebView) authenticate API calls with the token
  // returned from /api/auth/token.
  plugins: [bearer()],
});

export type Session = typeof auth.$Infer.Session;
