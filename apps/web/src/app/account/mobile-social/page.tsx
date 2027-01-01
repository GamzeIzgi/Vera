"use client";
/**
 * Google sign-in for the iPhone/Android app. The app opens this page in the
 * system's secure sign-in sheet (Google blocks sign-in inside embedded web views).
 * It starts the normal Better Auth social sign-in; when it finishes,
 * /api/auth/mobile-callback hands the session back to the app (heyvera://auth).
 */
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useT } from "@/i18n/client";

const PROVIDERS = ["google"] as const;

function Start() {
  const { t, tServer } = useT();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const provider = params.get("provider") as (typeof PROVIDERS)[number] | null;
    const state = params.get("state") || "";
    if (!provider || !PROVIDERS.includes(provider) || !/^[A-Za-z0-9_-]{16,128}$/.test(state)) {
      setError("This sign-in link is not valid. Go back to the app and try again.");
      return;
    }
    const back = `/api/auth/mobile-callback?state=${encodeURIComponent(state)}`;
    void authClient.signIn
      .social({ provider, callbackURL: back, errorCallbackURL: back })
      .then(({ error: e }) => {
        if (e) setError(e.message || "Sign-in could not start. Go back to the app and try again.");
      });
  }, [params]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--c-bg)] p-6 text-center text-[var(--c-text)]">
      <p className={error ? "text-[var(--c-danger)]" : "text-[var(--c-muted)]"}>
        {error ? tServer(error) : t("Opening sign-in…")}
      </p>
    </main>
  );
}

export default function MobileSocialPage() {
  return (
    <Suspense fallback={null}>
      <Start />
    </Suspense>
  );
}
