"use client";
/**
 * App code — preserve the public API and behavior described below.
 *
 * Shipped v2 auth scaffolding. The <form onSubmit>, e.preventDefault(), and
 * window.location.href redirect are load-bearing for the mobile WebView auth
 * flow (AuthWebView intercepts the navigation to capture the session). DO NOT
 * replace <form onSubmit> with <button onClick>: sign-up then clears the
 * credentials and the button does nothing.
 *
 *   Safe:   restyle, rewrite copy, add form fields (pass `name` explicitly).
 *   Unsafe: replacing <form>, removing preventDefault, bypassing
 *           authClient.signUp.email, changing the callbackUrl redirect.
 */
'use client';

import { getSafeCallbackUrl } from '@/lib/safe-callback-url';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, Suspense, useState } from 'react';
import { SocialSignInButtons } from '@/components/SocialSignInButtons';
import { authClient } from '@/lib/auth-client';
import { useT } from '@/i18n/client';

function SignUpForm() {
  const { t, tServer } = useT();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    // The server backfills `name` from the email local-part when it's missing,
    // so email + password is enough.
    const { error: signUpError } = await authClient.signUp.email({
      email,
      password,
      name: '',
    });

    if (signUpError) {
      setError(tServer(signUpError.message ?? 'The account could not be created.'));
      setLoading(false);
      return;
    }

    if (typeof window !== 'undefined') {
      window.location.href = getSafeCallbackUrl({ callbackUrl, origin: window.location.origin });
    } else {
      console.warn('signup: window is undefined; cannot redirect to callbackUrl');
    }
  };

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-[var(--c-bg)] p-[16px] text-[var(--c-text)]">
      <form
        onSubmit={(e) => {
          void onSubmit(e);
        }}
        className="flex w-full max-w-[400px] flex-col gap-[16px] rounded-[16px] bg-[var(--c-surface)] p-[24px] shadow"
      >
        <h1 className="text-[24px] font-semibold">{t("Create an account")}</h1>

        <label className="flex flex-col gap-[4px] text-[14px]">
          {t("Email")}
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-[10px] border border-[var(--c-line)] bg-[var(--c-bg)] p-[10px] text-[16px] text-[var(--c-text)] outline-none focus:border-[#85CED1]"
          />
        </label>

        <label className="flex flex-col gap-[4px] text-[14px]">
          {t("Password")}
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-[10px] border border-[var(--c-line)] bg-[var(--c-bg)] p-[10px] text-[16px] text-[var(--c-text)] outline-none focus:border-[#85CED1]"
          />
        </label>

        {error && (
          <div className="rounded-[8px] bg-[var(--c-danger-soft)] p-[10px] text-[14px] text-[var(--c-danger)]">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="rounded-[12px] bg-[#85CED1] p-[12px] text-[16px] font-bold text-[#0B0F14] disabled:opacity-50"
        >
          {loading ? t("Creating account…") : t("Sign up")}
        </button>

        <SocialSignInButtons callbackUrl={callbackUrl} />

        <a
          href={`/account/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`}
          className="text-center text-[14px] text-[var(--c-accent-text)] hover:underline"
        >
          {t("Already have an account? Sign in")}
        </a>
      </form>
    </main>
  );
}

export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpForm />
    </Suspense>
  );
}
