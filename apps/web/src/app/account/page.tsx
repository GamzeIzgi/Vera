"use client";

// Vera — Account: who is signed in, sign out, delete the account (App Store 5.1.1(v)).

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { api, friendlyError, Shell, Card, UsageNote } from "@/components/vera/shared";
import { useT } from "@/i18n/client";
import { PlanPicker } from "@/components/vera/PlanPicker";

export default function AccountPage() {
  const { t } = useT();
  const { data: session, isPending } = authClient.useSession();
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isPending) return <Shell back="/library">{null}</Shell>;
  if (!session?.user) {
    if (typeof window !== "undefined") window.location.href = "/account/signin?callbackUrl=/account";
    return <Shell back="/library">{null}</Shell>;
  }

  async function signOut() {
    await authClient.signOut();
    window.location.href = "/";
  }

  async function deleteAccount() {
    if (confirm !== "DELETE") return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/account", { method: "DELETE", body: JSON.stringify({ confirm }) });
      await authClient.signOut().catch(() => {});
      window.location.href = "/?deleted=1";
    } catch (e) {
      setError(friendlyError(e, t("The account could not be deleted.")));
      setBusy(false);
    }
  }

  return (
    <Shell back="/library">
      <h1 className="text-[28px] font-extrabold">{t("My account")}</h1>

      <Card className="mt-5">
        <div className="text-[13px] text-[var(--c-muted)]">{t("Signed in as")}</div>
        <div className="mt-1 font-semibold [overflow-wrap:anywhere]">
          {session.user.name ? `${session.user.name} · ` : ""}
          {session.user.email}
        </div>
        <button
          onClick={() => void signOut()}
          className="mt-4 rounded-xl bg-[var(--c-surface2)] px-5 py-2 text-[14px] font-bold text-[var(--c-text)]"
        >
          {t("Sign out")}
        </button>
      </Card>

      <h2 id="plans" className="mt-6 text-[15px] font-bold text-[var(--c-muted)]">{t("Plan")}</h2>
      <UsageNote className="mt-2" />
      <PlanPicker />

      <Card className="mt-5 border-2 border-[var(--c-danger-soft)]">
        <h2 className="text-[18px] font-bold text-[var(--c-danger)]">{t("Delete account")}</h2>
        <p className="mt-2 text-[14px] text-[var(--c-muted)]">
          {t("This permanently deletes your account and everything in it: your documents, listens, audio files and listening progress. This cannot be undone.")}
        </p>
        <label className="mt-4 block text-[13px] text-[var(--c-muted)]">
          {t("Type DELETE to confirm")}
        </label>
        <input
          value={confirm}
          onChange={(e) => setConfirm(e.target.value.trim().toUpperCase())}
          autoComplete="off"
          autoCapitalize="characters"
          className="mt-1 w-full rounded-xl border-2 border-[var(--c-line)] bg-[var(--c-surface)] px-4 py-3 text-[16px] text-[var(--c-text)] outline-none focus:border-[var(--c-danger)]"
        />
        {error && (
          <div className="mt-3 rounded-xl bg-[var(--c-danger-soft)] p-3 text-[14px] text-[var(--c-danger)]">{error}</div>
        )}
        <button
          onClick={() => void deleteAccount()}
          disabled={confirm !== "DELETE" || busy}
          className="mt-4 w-full rounded-2xl bg-[#FF5A6E] py-3 text-[16px] font-bold text-white disabled:opacity-40"
        >
          {busy ? t("Deleting…") : t("Delete my account")}
        </button>
      </Card>

      <p className="mt-6 text-center text-[12px] text-[var(--c-muted)]">
        <a href="/" className="underline">
          {t("About HeyVera")}
        </a>
        <span className="mx-2">·</span>
        <a href="/privacy" className="underline">
          {t("Privacy Policy")}
        </a>
      </p>
    </Shell>
  );
}
