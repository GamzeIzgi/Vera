"use client";
/**
 * App code — preserve the public API and behavior described below.
 *
 * Shipped v2 auth scaffolding. The useEffect-on-mount → authClient.signOut →
 * window.location.href redirect is load-bearing for the mobile WebView's
 * "sign out" flow. Safe to restyle the spinner / copy; unsafe to bypass
 * authClient.signOut or change the redirect behavior.
 */
'use client';

import { getSafeCallbackUrl } from '@/lib/safe-callback-url';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { authClient } from '@/lib/auth-client';
import { useT } from '@/i18n/client';

function LogoutHandler() {
  const { t } = useT();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') || '/';
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { error: signOutError } = await authClient.signOut();
      if (cancelled) return;
      if (signOutError) {
        setError(signOutError.message ?? 'Sign out failed');
        return;
      }
      if (typeof window !== 'undefined') {
        window.location.href = getSafeCallbackUrl({ callbackUrl, origin: window.location.origin });
      } else {
        console.warn('logout: window is undefined; cannot redirect to callbackUrl');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [callbackUrl]);

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-gray-50 p-[16px]">
      <div className="flex flex-col items-center gap-[12px] text-[14px] text-gray-600">
        {error ? <span className="text-red-600">{error}</span> : <span>{t("Signing out…")}</span>}
      </div>
    </main>
  );
}

export default function LogoutPage() {
  return (
    <Suspense>
      <LogoutHandler />
    </Suspense>
  );
}
