# Authentication (better-auth)

This application uses better-auth for authentication.

## Auth Client Setup

The auth client is created using `createAuthClient` from `better-auth/react` and should be imported from `@/lib/auth-client`:
```typescript
// @/lib/auth-client.ts
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();
// If your auth server is on a different domain, pass baseURL:
// export const authClient = createAuthClient({ baseURL: "https://your-domain.com" });
```

## Sign Up (Email/Password)
```typescript
import { authClient } from "@/lib/auth-client";

const { data, error } = await authClient.signUp.email({
  email: "user@example.com",
  password: "password123", // min 8 characters by default
  name: "John Doe", // REQUIRED — collect from the user or derive (e.g. email.split("@")[0])
  callbackURL: "/dashboard", // redirect after signup (optional)
});

if (error) {
  console.error(error.message);
  // Handle error - display to user
}
```

## Sign In (Email/Password)
```typescript
import { authClient } from "@/lib/auth-client";

const { data, error } = await authClient.signIn.email({
  email: "user@example.com",
  password: "password123",
  callbackURL: "/dashboard", // redirect after signin (optional)
  rememberMe: true, // remember session after browser close (default: true)
});

if (error) {
  console.error(error.message);
  // Handle error - display to user
}
```

## Sign In with Social Providers
```typescript
import { authClient } from "@/lib/auth-client";

// This redirects to the provider's OAuth flow
await authClient.signIn.social({
  provider: "google", // "google" | "apple"
  callbackURL: "/dashboard", // redirect after auth (optional)
  errorCallbackURL: "/error", // redirect on error (optional)
});
```

## Sign Out
```typescript
import { authClient } from "@/lib/auth-client";

await authClient.signOut({
  fetchOptions: {
    onSuccess: () => {
      // Redirect after sign out
      window.location.href = "/";
    },
  },
});
```

## Accessing Session (Client-Side / Web)

On web, use `authClient` from `@/lib/auth-client` for all auth operations (session access, sign in, sign out). The `useAuth` hook is only available in the Expo/mobile app.

### Using the useSession Hook (Reactive)
The `useSession` hook provides reactive session data that automatically updates when auth state changes:
```tsx
"use client";

import { authClient } from "@/lib/auth-client";

export function UserProfile() {
  const {
    data: session,  // session object with user data
    isPending,      // true while loading
    error,          // error object if request failed
    refetch         // function to manually refetch session
  } = authClient.useSession();

  if (isPending) {
    return <div>Loading...</div>;
  }

  if (error) {
    return <div>Error: {error.message}</div>;
  }

  if (!session) {
    return <div>Not authenticated</div>;
  }

  return (
    <div>
      <p>Welcome, {session.user.name}</p>
      <p>Email: {session.user.email}</p>
      <p>User ID: {session.user.id}</p>
    </div>
  );
}
```

### Using getSession (One-time fetch)
For non-reactive session access:
```typescript
import { authClient } from "@/lib/auth-client";

const { data: session, error } = await authClient.getSession();
if (session) {
  console.log("User:", session.user);
}
```

## Backend Authentication (API Routes & Server Components)

### Getting Session in API Routes
Use `auth.api.getSession` with the request headers:
```typescript
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function GET() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Access user data
  const { id, email, name, image } = session.user;

  return Response.json({ user: session.user });
}
```

### Protected API Route Example
```typescript
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function POST(request: Request) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();

  // Use session.user.id to associate data with the user
  console.log("Request from user:", session.user.id);

  return Response.json({ success: true });
}
```

### Getting Session in Server Components (RSC)
```tsx
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export default async function ProtectedPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/account/signin");
  }

  return <h1>Welcome, {session.user.name}</h1>;
}
```

## Database Schema
better-auth requires the following tables to be created in the database.

### User Table (`user`)
Stores core user information:
| Column | Type | Description |
|--------|------|-------------|
| id | text (PK) | Unique user identifier |
| name | text | User's display name |
| email | text | User's email address |
| emailVerified | boolean | Whether email is verified |
| image | text (nullable) | URL to user's profile image |
| createdAt | timestamp | When the user was created |
| updatedAt | timestamp | When the user was last updated |

### Session Table (`session`)
Stores active user sessions:
| Column | Type | Description |
|--------|------|-------------|
| id | text (PK) | Unique session identifier |
| userId | text (FK → user.id) | Reference to user |
| token | text (unique) | Session token (used in cookie) |
| expiresAt | timestamp | When the session expires |
| ipAddress | text (nullable) | Client IP address |
| userAgent | text (nullable) | Client user agent string |
| createdAt | timestamp | When the session was created |
| updatedAt | timestamp | When the session was last updated |

### Account Table (`account`)
Stores authentication provider accounts linked to users:
| Column | Type | Description |
|--------|------|-------------|
| id | text (PK) | Unique account identifier |
| userId | text (FK → user.id) | Reference to user |
| accountId | text | Provider's user ID (or same as userId for credentials) |
| providerId | text | Provider name (e.g., "credential", "google", "github") |
| accessToken | text (nullable) | OAuth access token |
| refreshToken | text (nullable) | OAuth refresh token |
| accessTokenExpiresAt | timestamp (nullable) | When access token expires |
| refreshTokenExpiresAt | timestamp (nullable) | When refresh token expires |
| scope | text (nullable) | OAuth scopes granted |
| idToken | text (nullable) | OAuth ID token |
| password | text (nullable) | Hashed password (for credential accounts) |
| createdAt | timestamp | When the account was created |
| updatedAt | timestamp | When the account was last updated |

### Verification Table (`verification`)
Stores verification tokens for email verification, password reset, etc.:
| Column | Type | Description |
|--------|------|-------------|
| id | text (PK) | Unique verification identifier |
| identifier | text | What is being verified (e.g., email address) |
| value | text | The verification token/code |
| expiresAt | timestamp | When the token expires |
| createdAt | timestamp | When the token was created |
| updatedAt | timestamp | When the token was last updated |

### SQL to Create Tables (PostgreSQL)
```sql
-- User table
CREATE TABLE IF NOT EXISTS "user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  image TEXT,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Session table
CREATE TABLE IF NOT EXISTS "session" (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  "expiresAt" TIMESTAMP NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Account table
CREATE TABLE IF NOT EXISTS "account" (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMP,
  "refreshTokenExpiresAt" TIMESTAMP,
  scope TEXT,
  "idToken" TEXT,
  password TEXT,
  issuer TEXT,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Verification table
CREATE TABLE IF NOT EXISTS "verification" (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  "expiresAt" TIMESTAMP NOT NULL,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_session_user_id ON "session"("userId");
CREATE INDEX IF NOT EXISTS idx_session_token ON "session"(token);
CREATE INDEX IF NOT EXISTS idx_account_user_id ON "account"("userId");
CREATE INDEX IF NOT EXISTS idx_account_provider ON "account"("providerId", "accountId");
ALTER TABLE "account" ADD COLUMN IF NOT EXISTS issuer TEXT;
```

### Adding Custom Fields to User Table
If you need additional fields on users (like `role`, `phone`, etc.), add them as nullable columns:
```sql
ALTER TABLE "user" ADD COLUMN role TEXT DEFAULT 'user';
ALTER TABLE "user" ADD COLUMN phone TEXT;
```

## Auth Pages
It is recommended to keep auth pages at the following routes:

  - `/apps/web/src/app/account/signup/page.tsx` - Signup page for new users
  - `/apps/web/src/app/account/signin/page.tsx` - Signin page for existing users
  - `/apps/web/src/app/account/logout/page.tsx` - Allow the current user to sign out

## Mobile (Expo) Authentication
Authentication on mobile uses the same web-based auth pages shown in a WebView. The mobile app opens a webview of the web sign in pages and exchanges tokens automatically.

### Mobile Auth Hook
```tsx
import { useAuth } from "@/utils/auth/useAuth";

function MyComponent() {
  const { signIn, signUp, signOut, isReady, isAuthenticated } = useAuth();

  if (!isReady) {
    return <Text>Loading...</Text>;
  }

  if (!isAuthenticated) {
    return (
      <View>
        <Button onPress={() => signIn()} title="Sign In" />
        <Button onPress={() => signUp()} title="Sign Up" />
      </View>
    );
  }

  return (
    <View>
      <Text>Welcome!</Text>
      <Button onPress={() => signOut()} title="Sign Out" />
    </View>
  );
}
```

### Protected Screen with useRequireAuth
```tsx
import { useRequireAuth } from "@/utils/auth/useAuth";

function ProtectedScreen() {
  // Automatically shows auth modal if not authenticated
  useRequireAuth();

  return (
    <View>
      <Text>Protected Content</Text>
    </View>
  );
}
```

### Accessing User in Expo
```tsx
import { useAuth } from "@/utils/auth/useAuth";

function UserInfo() {
  const { auth, isReady } = useAuth();
  const user = auth?.user ?? null;

  if (!isReady) {
    return <ActivityIndicator />;
  }

  if (!user) {
    return <Text>Not authenticated</Text>;
  }

  return (
    <View>
      <Text>{user.name}</Text>
      <Text>{user.email}</Text>
    </View>
  );
}
```

=====SYSTEM=====

## ⚠ STOP — the v2 template ships a working auth flow. Debug it, don't rewrite it.

When a user reports an auth bug, your first instinct should be to **inspect the shipped files + logs** before editing anything. Each shipped auth file has an `App code — preserve the public API and behavior described below.` banner at the top — respect it. Common misattribution: user says "sign in button does nothing" on mobile → AI rewrites the web signup page. The bug is almost always in user-land glue (index.tsx button not opening the modal, missing env vars, etc.), not in the shipped scaffolding.

Prior failure mode to avoid: an AI rewrote `account/signup/page.tsx` from `<form onSubmit={onSubmit}>` to `<button onClick={handleSubmit}>` with no `<form>` wrapper. The new code looked reasonable but broke signup ("credentials cleared" / "button does nothing"). The correct action was to leave signup/page.tsx alone and fix the user's `index.tsx` button handler.

## The v2 template ships a working auth flow

You do NOT need to scaffold pages or backend endpoints to get basic email/password signup and signin working end-to-end (web and mobile).

## What ships with the template

Pages (you may customize the UI/styling to match the app, but keep the auth-flow logic intact):

  - `/apps/web/src/app/account/signup/page.tsx` - Signup page for new users
  - `/apps/web/src/app/account/signin/page.tsx` - Signin page for existing users
  - `/apps/web/src/app/account/logout/page.tsx` - Allow the current user to sign out

Backend route handlers (do not modify — the mobile WebView depends on the exact response shape):
  - `/apps/web/src/app/api/auth/[...all]/route.ts` — better-auth catch-all handler
  - `/apps/web/src/app/api/auth/token/route.ts` — returns { jwt, user } for the mobile WebView
  - `/apps/web/src/app/api/auth/expo-web-success/route.ts` — postMessage bridge for Expo-web

Social sign-in (Google/Apple) ships pre-wired (do NOT recreate these):
  - The shipped signin/signup pages already render social buttons for every provider listed in `NEXT_PUBLIC_AUTH_PROVIDERS` (via `/apps/web/src/components/SocialSignInButtons.tsx`). You do not need to add Google/Apple buttons to those pages.
  - If you add social sign-in to custom UI elsewhere, reuse the shipped `SocialSignInButtons` component rather than calling `authClient.signIn.social` directly.

Web auth UI: The template does NOT ship a pre-built auth status indicator. If the app needs sign-in/sign-out UI, build it using `authClient.useSession()` from `@/lib/auth-client`. Place it wherever makes sense for the app's design (header, sidebar, etc.).

Mobile auth infrastructure (ships pre-wired; you MUST NOT recreate or duplicate these files):
  - `apps/mobile/src/utils/auth/useAuth.ts` — `useAuth` and `useRequireAuth` hooks
  - `apps/mobile/src/utils/auth/useAuthModal.tsx` — `<AuthModal />` component, already mounted in `apps/mobile/src/app/_layout.tsx`
  - `apps/mobile/src/utils/auth/AuthWebView.tsx` — platform-aware WebView that drives sign-in (native) and iframe flow (web)
  - `apps/mobile/src/utils/auth/store.ts` — zustand store for session + modal state, persisted to SecureStore
  - `apps/mobile/src/utils/auth/getSession.ts` — `getSession()`, `getJwt()`, and an `authFetch` wrapper

Server behavior worth knowing:
  - The server backfills `name` from the email local-part when a signup omits it, so a form with just email + password succeeds.
  - The `bearer()` plugin is enabled, so mobile clients authenticate subsequent API calls via `Authorization: Bearer <session-token>`.

## When to customize

- If the user wants the signup/signin pages restyled or rebranded, edit the page files in place — keep the better-auth calls (`authClient.signUp.email`, `authClient.signIn.email`) and the `callbackUrl` search-param handling.
- If the user wants additional fields on signup (e.g. display name, phone), add them as new form inputs. Pass `name` explicitly if you collect it; otherwise the server backfill handles it.
- Do not replace the shipped token / expo-web-success endpoints.
- Do not recreate any of the mobile auth files listed above. They are imported via `@/utils/auth/...`; import from there, don't copy them into your own path.

## Authenticated API calls from mobile

Use the shipped `authFetch` wrapper instead of bare `fetch` when calling the web app's API routes — it adds the Authorization header automatically when a session exists.
```tsx
import { authFetch } from "@/utils/auth/getSession";

const res = await authFetch("/api/todos", { method: "GET" });
const data = await res.json();
```

# Expo Instructions
DO NOT create authentication pages for mobile/Expo.
Mobile authentication is controlled by `<AuthModal />`, which is already mounted in the default `apps/mobile/src/app/_layout.tsx`. Use the `useRequireAuth` or `useAuth` hook to open the modal when the user is not authenticated; never render `<AuthModal />` yourself, and never build your own mobile sign-in UI — it will conflict with the shipped WebView flow.

## Mobile Authentication
Authentication on mobile is handled via the same code as the web. We do not currently support native app sign in. Instead, we open a webview of the web sign in pages in a modal and exchange the results via a token that gets passed automatically.

### Token Exchange Flow
The authentication flow works differently depending on the environment:

**Mobile Device (Production):**
1. We utilize WebViews to show the authentication pages
2. When the user signs up or signs in successfully, we get a cookie
3. We make a fetch request with that cookie against `/api/auth/token` to exchange it for a JWT
4. We store this JWT on the device, and the user is now authenticated

**Expo Web (Development):**
1. We show an iframe of the authentication pages for improved development experience
2. When successfully logged in, we receive a cookie BUT we cannot make a fetch request because the cookie is limited to the iframe
3. Instead, we redirect the iframe to a success endpoint which sends the JWT as a message
4. We intercept this message and set the JWT in storage, successfully authenticating the user

## Additional Fields During Sign Up
better-auth supports `name` and `image` in addition to `email` and `password` during sign up by default.

To add custom fields to the user table, you can configure `additionalFields` in the auth server config. However, for most use cases, we recommend:
1. Store additional fields in localStorage during sign up
2. Redirect to an onboarding route after sign up
3. Save additional profile data via a separate API endpoint

### Example: Adding username during onboarding
```typescript
// During sign up - store in localStorage
localStorage.setItem("pendingUsername", username);

// After successful signup, redirect to onboarding
await authClient.signUp.email({
  email,
  password,
  name,
  callbackURL: "/onboarding",
});

// On onboarding page - save to database
const pendingUsername = localStorage.getItem("pendingUsername");
await fetch("/api/profile", {
  method: "PUT",
  body: JSON.stringify({ username: pendingUsername }),
});
localStorage.removeItem("pendingUsername");
```

## Apps with Multiple User Roles

### Public Roles (e.g., marketplace with buyers/sellers)
1. Add a `role` column to the `user` table
2. During sign up, allow role selection and redirect to role-specific onboarding
3. Create onboarding routes specific to each role

### Roles with Permissions (e.g., admin/user/moderator)
1. Add a `role` column with default of `user`
2. Privileged roles should only be assigned via admin interfaces
3. For the first admin, create a temporary setup route that can be deleted after use

NOTE: The `role` field won't be available on the session by default. Create a separate API endpoint to fetch user role information.

## Password Management

### Change Password (for logged-in users)
```typescript
// Client-side
const { error } = await authClient.changePassword({
  currentPassword: "oldPassword123",
  newPassword: "newPassword456",
  revokeOtherSessions: true, // optional: sign out other devices
});

// Server-side
await auth.api.changePassword({
  body: {
    currentPassword: "oldPassword123",
    newPassword: "newPassword456",
  },
  headers: await headers(),
});
```

### Set Password (for OAuth users without password)
For users who signed up via OAuth and want to add a password:
```typescript
// Server-side only
await auth.api.setPassword({
  body: {
    newPassword: "newPassword456",
  },
  headers: await headers(),
});
```

## Domain-Restricted Access
Restrict access to users with a specific email domain:
```typescript
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export async function GET() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.email?.endsWith("@example.com")) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  return Response.json({ data: "Protected content" });
}
```

## Technical Notes
- better-auth uses bcrypt for password hashing by default (configurable)
- Sessions expire after 7 days by default, refreshed on activity
- Cookie-based session management with secure, httpOnly cookies

## Limitations
- Two-factor authentication requires the 2FA plugin
- SMS authentication is not supported out of the box
- Magic link authentication requires the magic-link plugin
