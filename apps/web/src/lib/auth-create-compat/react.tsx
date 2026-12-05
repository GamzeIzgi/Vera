/**
 * Lets code written for Anything's V1 sign-in, which imports
 * `@auth/create/react`, run on Better Auth. next.config.js points
 * `@auth/create/react` at this file.
 *
 * - SessionProvider only renders its children: Better Auth needs no provider.
 * - signIn, signUp and useSession are Better Auth's own. Their arguments and
 *   results differ from V1's, so update code that relies on V1's shapes.
 * - signOut signs out with Better Auth. Called the V1 way, with nothing or
 *   with `callbackUrl` and `redirect`, it then goes to `callbackUrl`
 *   (default `/`) as V1's signOut did, unless `redirect` is false or
 *   signing out failed. Called with Better Auth's own options, such as
 *   `fetchOptions`, it passes them on and leaves navigation to the caller.
 */
'use client';

import type { ReactNode } from 'react';
import { signOut as betterAuthSignOut } from '@/lib/auth-client';

export { signIn, signUp, useSession } from '@/lib/auth-client';

type BetterAuthSignOutArgs = Parameters<typeof betterAuthSignOut>;

type SignOutOptions = NonNullable<BetterAuthSignOutArgs[0]> & {
  callbackUrl?: string;
  redirect?: boolean;
};

export async function signOut(
  options: SignOutOptions = {},
  fetchOptions?: BetterAuthSignOutArgs[1]
) {
  const { callbackUrl, redirect, ...betterAuthOptions } = options;
  const result = await betterAuthSignOut(betterAuthOptions, fetchOptions);
  // Code written for Better Auth's signOut handles what comes next itself,
  // for example in fetchOptions.onSuccess.
  const calledTheBetterAuthWay =
    fetchOptions !== undefined || Object.keys(betterAuthOptions).length > 0;
  // A failed sign-out may leave the user signed in, so stay and return the
  // error for the caller to handle.
  if (
    !calledTheBetterAuthWay &&
    !result.error &&
    redirect !== false &&
    typeof window !== 'undefined'
  ) {
    window.location.href = callbackUrl ?? '/';
  }
  return result;
}

export function SessionProvider({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export default SessionProvider;
