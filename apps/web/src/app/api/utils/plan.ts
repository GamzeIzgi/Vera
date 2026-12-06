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

export type PlanId = "trial" | "free" | "unlimited";

export const TRIAL_DAYS = 7;
export const TRIAL_SECONDS = 3 * 3600;
export const FREE_MONTHLY_SECONDS = 30 * 60;
export const OCR_PAGES = { trial: 30, free: 5, unlimited: 30 } as const;
// Accounts created before limits existed get their trial from this day on.
const LIMITS_START = Date.parse("2026-12-06T00:00:00Z");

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
  ocrPages: number;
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

  if (email && unlimitedEmails().includes(email)) {
    return {
      plan: "unlimited",
      limitSeconds: null,
      usedSeconds: 0,
      remainingSeconds: null,
      periodEndsAt: null,
      podcast: true,
      ocrPages: OCR_PAGES.unlimited,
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
      ocrPages: OCR_PAGES.trial,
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
    ocrPages: OCR_PAGES.free,
  };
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
  return status.plan === "trial"
    ? "You have used the 3 hours of your trial week. Plus and Pro plans are coming soon; until then you can listen again to everything you have already made."
    : `You have used this month's 30 free minutes. They renew on ${when}. Plus and Pro plans are coming soon; you can still listen again to everything you have already made.`;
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
