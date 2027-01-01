"use client";

// Account page: choose Plus/Pro (Stripe Checkout) or manage the subscription (Stripe
// customer portal). Payments are handled by Stripe Managed Payments.

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, friendlyError, useUsage } from "@/components/vera/shared";
import { LOCALE } from "@/i18n/core";
import { useT } from "@/i18n/client";
import { euro } from "@/i18n/money";

const PLANS = {
  plus: { name: "Plus", points: ["8 hours of new audio a month", "Two-host podcast", "Download the text as a Word file"], month: 7.99, year: 59 },
  pro: { name: "Pro", points: ["25 hours of new audio a month", "Everything in Plus"], month: 14.99, year: 119 },
} as const;
type Plan = keyof typeof PLANS;

export function PlanPicker() {
  const { data: usage } = useUsage();
  const { t, lang } = useT();
  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric" });
  const queryClient = useQueryClient();
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [plan, setPlan] = useState<Plan>("plus");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null); // English text, translated when shown

  // Back from Stripe Checkout
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("checkout");
    if (result === "success") {
      setNotice("Activating your plan…");
      api("/api/billing/sync", { method: "POST" })
        .catch(() => {})
        .finally(async () => {
          await queryClient.invalidateQueries({ queryKey: ["usage"] });
          setNotice("Thank you! Your plan is active.");
        });
    } else if (result === "cancelled") {
      setNotice("Payment cancelled. Nothing was charged.");
    }
  }, [queryClient]);

  if (!usage) return null;
  const b = usage.billing;

  async function go(path: string, body?: object) {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api<{ url: string }>(path, {
        method: "POST",
        body: JSON.stringify(body ?? {}),
      });
      window.location.href = url;
    } catch (e) {
      setError(friendlyError(e, t("The payment page could not be opened. Please try again.")));
      setBusy(false);
    }
  }

  const subscribed = !!b.plan && !!b.status && ["active", "trialing", "past_due"].includes(b.status);

  return (
    <div className="mt-3">
      {notice && (
        <div className="mb-3 rounded-xl bg-[var(--c-accent-soft)] px-4 py-3 text-[14px] text-[var(--c-accent-soft-text)]">{t(notice)}</div>
      )}

      {!b.enabled ? (
        <p className="text-[13px] text-[var(--c-muted)]">
          {t("Plus (8 hours a month) and Pro (25 hours a month) are coming soon.")}
        </p>
      ) : subscribed && b.store === "app_store" ? (
        <div className="rounded-2xl bg-[var(--c-surface)] p-4">
          <div className="font-semibold">
            {PLANS[b.plan!].name}, {b.interval === "year" ? t("yearly") : t("monthly")}, {t("bought in the iPhone app")}
          </div>
          <div className="mt-1 text-[13px] text-[var(--c-muted)]">
            {b.renewsAt
              ? `${t(b.cancelAtPeriodEnd ? "Ends on {date}." : "Renews on {date}.", { date: fmtDate(b.renewsAt) })} `
              : ""}
            {t("Apple manages this subscription: change or cancel it on your iPhone in Settings → your name → Subscriptions.")}
          </div>
        </div>
      ) : subscribed ? (
        <div className="rounded-2xl bg-[var(--c-surface)] p-4">
          <div className="font-semibold">
            {PLANS[b.plan!].name}, {b.interval === "year" ? t("yearly") : t("monthly")}
          </div>
          <div className="mt-1 text-[13px] text-[var(--c-muted)]">
            {b.status === "past_due"
              ? t("The last payment did not go through. Update your card to keep your plan.")
              : b.renewsAt
              ? t(b.cancelAtPeriodEnd ? "Ends on {date}." : "Renews on {date}.", { date: fmtDate(b.renewsAt) })
              : ""}
          </div>
          <button
            onClick={() => void go("/api/billing/portal")}
            disabled={busy}
            className="mt-3 rounded-xl bg-[var(--c-surface2)] px-5 py-2 text-[14px] font-bold text-[var(--c-text)] disabled:opacity-60"
          >
            {busy ? t("Opening…") : t("Manage subscription")}
          </button>
          <p className="mt-2 text-[12px] text-[var(--c-muted)]">
            {t("Change plan, update your card, see invoices or cancel.")}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--c-surface)] p-4">
          <div className="flex gap-2" role="radiogroup" aria-label={t("Billing period")}>
            {(["year", "month"] as const).map((iv) => (
              <button
                key={iv}
                role="radio"
                aria-checked={interval === iv}
                onClick={() => setInterval(iv)}
                className={`flex-1 rounded-xl border-2 px-3 py-2 text-[14px] font-semibold ${
                  interval === iv
                    ? "border-[#85CED1] bg-[var(--c-accent-soft)] text-[var(--c-text)]"
                    : "border-transparent bg-[var(--c-surface2)] text-[var(--c-muted)]"
                }`}
              >
                {iv === "year" ? `${t("Yearly")} (−38%)` : t("Monthly")}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label={t("Plan")}>
            {(Object.keys(PLANS) as Plan[]).map((p) => (
              <button
                key={p}
                role="radio"
                aria-checked={plan === p}
                onClick={() => setPlan(p)}
                className={`flex items-center justify-between rounded-xl border-2 px-4 py-3 text-left ${
                  plan === p ? "border-[#85CED1] bg-[var(--c-accent-soft)]" : "border-transparent bg-[var(--c-surface2)]"
                }`}
              >
                <span>
                  <span className="block font-bold">{PLANS[p].name}</span>
                  <span className="block text-[13px] text-[var(--c-muted)]">
                    {PLANS[p].points.map((point) => t(point)).join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 pl-3 text-right">
                  <span className="block font-bold">{euro(PLANS[p][interval], lang)}</span>
                  <span className="block text-[12px] text-[var(--c-muted)]">
                    {interval === "year" ? t("a year") : t("a month")}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <button
            onClick={() => void go("/api/billing/checkout", { plan, interval })}
            disabled={busy}
            className="mt-4 w-full rounded-2xl bg-[#85CED1] py-3 text-[16px] font-bold text-[#0B0F14] disabled:opacity-60"
          >
            {busy ? t("Opening…") : t("Continue with {plan}", { plan: PLANS[plan].name })}
          </button>
          <p className="mt-2 text-[12px] text-[var(--c-muted)]">
            {t("Secure payment by Stripe. Cancel anytime; your plan stays until the end of the paid period.")}
          </p>
        </div>
      )}
      {b.setup && (
        <p className="mt-3 text-[12px] text-[var(--c-muted)]">
          Payments setup (visible only to you): Stripe key: {b.setup.key}; webhook secret:{" "}
          {b.setup.webhook ? "set" : "missing"}.
        </p>
      )}
      {error && (
        <div className="mt-3 rounded-xl bg-[var(--c-danger-soft)] p-3 text-[14px] text-[var(--c-danger)]">{error}</div>
      )}
    </div>
  );
}
