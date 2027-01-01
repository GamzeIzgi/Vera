"use client";
/**
 * App code — preserve the public API and behavior described below.
 *
 * Renders the social sign-in buttons on the signin/signup pages. The set of
 * providers comes from NEXT_PUBLIC_AUTH_PROVIDERS, a comma-separated
 * list, so a provider only appears here once it's listed and its OAuth
 * credentials are set. Clicks run the better-auth social flow.
 *
 *   Safe:   restyle the buttons, reorder providers.
 *   Unsafe: bypassing authClient.signIn.social.
 */
'use client';

import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { useT } from '@/i18n/client';

const KNOWN_PROVIDERS = ['google', 'apple'] as const;
type SocialProvider = (typeof KNOWN_PROVIDERS)[number];

const PROVIDER_LABELS: Record<SocialProvider, string> = {
  google: 'Google',
  apple: 'Apple',
};

const enabledProviders = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS ?? '')
  .split(',')
  .map((p) => p.trim())
  .filter((p): p is SocialProvider => KNOWN_PROVIDERS.includes(p as SocialProvider));

export function SocialSignInButtons({ callbackUrl }: { callbackUrl: string }) {
  const { t, tServer } = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<SocialProvider | null>(null);

  // The mobile app shows this page in a web view (callbackUrl=/api/auth/token),
  // where Google blocks sign-in (disallowed_useragent). Hide social buttons there.
  if (enabledProviders.length === 0 || callbackUrl.includes('/api/auth/token')) {
    return null;
  }

  const onClick = async (provider: SocialProvider) => {
    setError(null);
    setPending(provider);

    const { error: socialError } = await authClient.signIn.social({
      provider,
      callbackURL: callbackUrl,
    });
    if (socialError) {
      setError(tServer(socialError.message ?? 'Sign-in failed.'));
      setPending(null);
    }
  };

  return (
    <div className="flex flex-col gap-[12px]">
      <div className="flex items-center gap-[8px] text-[12px] text-[var(--c-muted)]">
        <span className="h-px flex-1 bg-[var(--c-line)]" />
        {t("or")}
        <span className="h-px flex-1 bg-[var(--c-line)]" />
      </div>

      {enabledProviders.map((provider) => (
        <button
          key={provider}
          type="button"
          disabled={pending !== null}
          onClick={() => {
            void onClick(provider);
          }}
          className="flex items-center justify-center gap-[8px] rounded-[12px] border border-[var(--c-line)] bg-[var(--c-surface)] p-[12px] text-[16px] font-medium text-[var(--c-text)] hover:bg-[var(--c-surface2)] disabled:opacity-50"
        >
          {pending === provider ? t("Redirecting…") : t("Continue with {plan}", { plan: PROVIDER_LABELS[provider] })}
        </button>
      ))}

      {error && (
        <div className="rounded-[8px] bg-[var(--c-danger-soft)] p-[10px] text-[14px] text-[var(--c-danger)]">{error}</div>
      )}
    </div>
  );
}
