"use client";

// Account page: choose Plus/Pro (Stripe Checkout) or manage the subscription (Stripe
// customer portal). Payments are handled by Stripe Managed Payments.

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, friendlyError, useUsage } from "@/components/vera/shared";

const PLANS = {
  plus: { name: "Plus", hours: "8 hours a month", extra: "Two-host podcast and text download (Word)", month: "€7.99", year: "€59" },
  pro: { name: "Pro", hours: "25 hours a month", extra: "Everything in Plus", month: "€14.99", year: "€119" },
} as const;
type Plan = keyof typeof PLANS;

export function PlanPicker() {
  const { data: usage } = useUsage();
  const queryClient = useQueryClient();
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [plan, setPlan] = useState<Plan>("plus");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Back from Stripe Checkout
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("checkout");
    if (result === "success") {
      setNotice("Thank you! Activating your plan…");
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
      setError(friendlyError(e, "The payment page could not be opened"));
      setBusy(false);
    }
  }

  const subscribed = !!b.plan && !!b.status && ["active", "trialing", "past_due"].includes(b.status);

  return (
    <div className="mt-3">
      {notice && (
        <div className="mb-3 rounded-xl bg-[var(--c-accent-soft)] px-4 py-3 text-[14px] text-[var(--c-accent-soft-text)]">{notice}</div>
      )}

      {!b.enabled ? (
        <p className="text-[13px] text-[var(--c-muted)]">
          Plus (8 hours a month) and Pro (25 hours a month) are coming soon.
        </p>
      ) : subscribed && b.store === "app_store" ? (
        <div className="rounded-2xl bg-[var(--c-surface)] p-4">
          <div className="font-semibold">
            {PLANS[b.plan!].name}, {b.interval === "year" ? "yearly" : "monthly"}, bought in the iPhone app
          </div>
          <div className="mt-1 text-[13px] text-[var(--c-muted)]">
            {b.renewsAt
              ? `${b.cancelAtPeriodEnd ? "Ends" : "Renews"} on ${new Date(b.renewsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. `
              : ""}
            Apple manages this subscription: change or cancel it on your iPhone in Settings → your
            name → Subscriptions.
          </div>
        </div>
      ) : subscribed ? (
        <div className="rounded-2xl bg-[var(--c-surface)] p-4">
          <div className="font-semibold">
            {PLANS[b.plan!].name}, {b.interval === "year" ? "yearly" : "monthly"}
          </div>
          <div className="mt-1 text-[13px] text-[var(--c-muted)]">
            {b.status === "past_due"
              ? "The last payment did not go through. Update your card to keep your plan."
              : b.renewsAt
              ? `${b.cancelAtPeriodEnd ? "Ends" : "Renews"} on ${new Date(b.renewsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.`
              : ""}
          </div>
          <button
            onClick={() => void go("/api/billing/portal")}
            disabled={busy}
            className="mt-3 rounded-xl bg-[var(--c-surface2)] px-5 py-2 text-[14px] font-bold text-[var(--c-text)] disabled:opacity-60"
          >
            {busy ? "Opening…" : "Manage subscription"}
          </button>
          <p className="mt-2 text-[12px] text-[var(--c-muted)]">
            Change plan, update your card, see invoices or cancel.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-[var(--c-surface)] p-4">
          <div className="flex gap-2" role="radiogroup" aria-label="Billing period">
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
                {iv === "year" ? "Yearly (save up to 38%)" : "Monthly"}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label="Plan">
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
                    {PLANS[p].hours} of new audio. {PLANS[p].extra}.
                  </span>
                </span>
                <span className="shrink-0 pl-3 text-right">
                  <span className="block font-bold">{PLANS[p][interval]}</span>
                  <span className="block text-[12px] text-[var(--c-muted)]">
                    {interval === "year" ? "a year" : "a month"}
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
            {busy ? "Opening…" : `Continue with ${PLANS[plan].name}`}
          </button>
          <p className="mt-2 text-[12px] text-[var(--c-muted)]">
            Secure payment by Stripe. Cancel anytime; your plan stays until the end of the
            paid period.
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
