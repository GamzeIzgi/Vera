// Plans and usage limits (Vera v1.3).
//
// Every new account starts with a 7-day trial: up to 3 hours of new audio and every
// feature. After that the Free plan gives 30 minutes of new audio per calendar month
// (UTC), single narrator only, and OCR of up to 5 pages per document. Only *generating*
// audio counts; listening again is free. Paid plans (Plus, Pro) come with payments.
//
// UNLIMITED_EMAILS (comma-separated, in Vercel) lists accounts without limits, e.g. the
// owner's, for testing.

import { randomUUID } from "crypto";
import sql from "./sql";
import { auth } from "@/lib/auth";
import { billingEnabled } from "@/lib/stripe";
import { ACTIVE_STATUSES, billingRow, type BillingRow } from "./billing";
import { appStoreActive, appStoreRow } from "./app-store";

export type PlanId = "trial" | "free" | "plus" | "pro" | "unlimited";

export const TRIAL_DAYS = 7;
export const TRIAL_SECONDS = 3 * 3600;
export const FREE_MONTHLY_SECONDS = 30 * 60;
export const OCR_PAGES = { trial: 30, free: 5, plus: 30, pro: 30, unlimited: 30 } as const;
export const PAID_SECONDS = { plus: 8 * 3600, pro: 25 * 3600 } as const;
// Accounts created before limits existed get their trial from this day on.
export const LIMITS_START = Date.parse("2026-12-06T00:00:00Z");

export interface PlanStatus {
  plan: PlanId;
  /** seconds of new audio allowed in the current period (null = unlimited) */
  limitSeconds: number | null;
  usedSeconds: number;
  /** null = unlimited */
  remainingSeconds: number | null;
  /** trial: when it ends; free: when the monthly allowance renews */
  periodEndsAt: string | null;
  podcast: boolean;
  /** the text of a listen as a Word file */
  textDownload: boolean;
  ocrPages: number;
  /** payments: whether they are switched on, and the user's subscription if any */
  billing: {
    enabled: boolean;
    plan: "plus" | "pro" | null;
    interval: "month" | "year" | null;
    status: string | null;
    cancelAtPeriodEnd: boolean;
    renewsAt: string | null;
    /** where the active paid plan was bought: "stripe" (website) or "app_store" (iPhone app) */
    store: "stripe" | "app_store" | null;
    /** only for UNLIMITED_EMAILS accounts: what the server sees of the Stripe setup */
    setup?: { key: string; webhook: boolean };
  };
}

function unlimitedEmails(): string[] {
  return (process.env.UNLIMITED_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

async function usedSince(userId: string, since: Date, until?: Date): Promise<number> {
  const end = until ? until.toISOString() : "9999-12-31T00:00:00Z";
  const rows = (await sql`
    SELECT COALESCE(SUM(seconds), 0)::float AS used FROM usage_events
    WHERE "userId" = ${userId} AND created_at >= ${since.toISOString()} AND created_at < ${end}
  `) as unknown as { used: number }[];
  return Number(rows[0]?.used ?? 0);
}

export async function planStatus(userId: string, now = new Date()): Promise<PlanStatus> {
  const ctx = await auth.$context;
  const user = (await ctx.internalAdapter.findUserById(userId)) as {
    email?: string;
    createdAt?: Date | string;
  } | null;
  const email = (user?.email || "").toLowerCase();

  const row = await billingRow(userId);
  const stripeActive = !!(
    row?.plan &&
    row.status &&
    ACTIVE_STATUSES.includes(row.status) &&
    row.current_period_end &&
    new Date(row.current_period_end) > now
  );
  const apple = await appStoreRow(userId);
  const appleActive = !stripeActive && appStoreActive(apple, now);
  const billing: PlanStatus["billing"] = appleActive
    ? {
        enabled: billingEnabled(email),
        plan: apple!.plan,
        interval: apple!.billing_interval,
        status: "active",
        cancelAtPeriodEnd: apple!.will_renew === false,
        renewsAt: apple!.expires_at ? new Date(apple!.expires_at).toISOString() : null,
        store: "app_store",
      }
    : {
        enabled: billingEnabled(email),
        plan: row?.plan ?? null,
        interval: row?.billing_interval ?? null,
        status: row?.status ?? null,
        cancelAtPeriodEnd: !!row?.cancel_at_period_end,
        renewsAt: row?.current_period_end ? new Date(row.current_period_end).toISOString() : null,
        store: stripeActive ? "stripe" : null,
      };

  if (email && unlimitedEmails().includes(email)) {
    const key = process.env.STRIPE_SECRET_KEY || "";
    billing.setup = {
      // Never the key itself: only which kind it is.
      key: !key
        ? "missing"
        : /^(sk|rk)_live_/.test(key)
        ? "live secret key"
        : /^(sk|rk)_test_/.test(key)
        ? "test secret key"
        : key.startsWith("pk_")
        ? "publishable key (wrong one: use the secret key sk_live_…)"
        : "unknown format",
      webhook: !!process.env.STRIPE_WEBHOOK_SECRET,
    };
    return {
      plan: "unlimited",
      limitSeconds: null,
      usedSeconds: 0,
      remainingSeconds: null,
      periodEndsAt: null,
      podcast: true,
      textDownload: true,
      ocrPages: OCR_PAGES.unlimited,
      billing,
    };
  }

  // Paid plan (website or App Store): allowance per billing month (a yearly plan still
  // gets it per month).
  const paid: BillingRow | null = stripeActive
    ? row
    : appleActive
    ? ({
        plan: apple!.plan,
        billing_interval: apple!.billing_interval,
        current_period_start: apple!.period_start,
        current_period_end: apple!.expires_at,
      } as BillingRow)
    : null;
  if (paid?.plan) {
    const row = paid;
    const { start, end } = paidMonth(row, now);
    const limit = PAID_SECONDS[row.plan!];
    const used = await usedSince(userId, start, end);
    return {
      plan: row.plan!,
      limitSeconds: limit,
      usedSeconds: used,
      remainingSeconds: Math.max(0, limit - used),
      periodEndsAt: end.toISOString(),
      podcast: true,
      textDownload: true,
      ocrPages: OCR_PAGES[row.plan!],
      billing,
    };
  }

  const created = user?.createdAt ? new Date(user.createdAt).getTime() : now.getTime();
  const trialStart = new Date(Math.max(created, LIMITS_START));
  const trialEnd = new Date(trialStart.getTime() + TRIAL_DAYS * 86400_000);

  if (now < trialEnd) {
    const used = await usedSince(userId, trialStart, trialEnd);
    return {
      plan: "trial",
      limitSeconds: TRIAL_SECONDS,
      usedSeconds: used,
      remainingSeconds: Math.max(0, TRIAL_SECONDS - used),
      periodEndsAt: trialEnd.toISOString(),
      podcast: true,
      textDownload: true,
      ocrPages: OCR_PAGES.trial,
      billing,
    };
  }

  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  // Trial minutes do not count against the first free month.
  const used = await usedSince(
    userId,
    new Date(Math.max(monthStart.getTime(), trialEnd.getTime())),
    nextMonth
  );
  return {
    plan: "free",
    limitSeconds: FREE_MONTHLY_SECONDS,
    usedSeconds: used,
    remainingSeconds: Math.max(0, FREE_MONTHLY_SECONDS - used),
    periodEndsAt: nextMonth.toISOString(),
    podcast: false,
    textDownload: false,
    ocrPages: OCR_PAGES.free,
    billing,
  };
}

// The current month of a subscription: monthly plans use the billing period; yearly plans
// are split into months counted from the period start.
function paidMonth(row: BillingRow, now: Date): { start: Date; end: Date } {
  const periodStart = new Date(row.current_period_start ?? now);
  const periodEnd = new Date(row.current_period_end!);
  if (row.billing_interval !== "year") return { start: periodStart, end: periodEnd };
  let start = periodStart;
  for (let i = 0; i < 12; i++) {
    const next = new Date(start);
    next.setUTCMonth(next.getUTCMonth() + 1);
    if (now < next || next >= periodEnd) return { start, end: next < periodEnd ? next : periodEnd };
    start = next;
  }
  return { start, end: periodEnd };
}

// Message when no new audio can be made (shown in the app).
export function limitMessage(status: PlanStatus): string {
  const when = status.periodEndsAt
    ? new Date(status.periodEndsAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      })
    : "";
  const again = "You can still listen again to everything you have already made.";
  const upgrade = status.billing.enabled
    ? "Upgrade under My account to keep listening."
    : "Plus and Pro plans are coming soon.";
  if (status.plan === "trial")
    return `You have used the 3 hours of your trial week. ${upgrade} ${again}`;
  if (status.plan === "plus")
    return `You have used this month's 8 hours of Plus. They renew on ${when}, or switch to Pro under My account. ${again}`;
  if (status.plan === "pro")
    return `You have used this month's 25 hours of Pro. They renew on ${when}. ${again}`;
  return `You have used this month's 30 free minutes. They renew on ${when}. ${upgrade} ${again}`;
}

export async function recordUsage(userId: string, narrationId: string, seconds: number) {
  if (!(seconds > 0)) return;
  try {
    await sql`
      INSERT INTO usage_events (id, "userId", "narrationId", seconds)
      VALUES (${randomUUID()}, ${userId}, ${narrationId}, ${seconds})
    `;
  } catch (e) {
    // Metering must never break listening.
    console.error("recordUsage failed", e);
  }
}
