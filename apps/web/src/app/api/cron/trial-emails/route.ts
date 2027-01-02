import { timingSafeEqual } from "crypto";
import sql from "@/app/api/utils/sql";
import { LIMITS_START, planStatus, TRIAL_DAYS } from "@/app/api/utils/plan";
import { emailLang } from "@/lib/email-lang";
import { sendTrialEmail, type TrialEmailKind } from "@/lib/trial-emails";

// GET /api/cron/trial-emails — run once a day by Vercel Cron (vercel.json). Sends each
// person at most one trial email per run, and each kind of email only once (email_log).
// Vercel calls it with "Authorization: Bearer $CRON_SECRET".
export const maxDuration = 60;

const DAY = 86400_000;

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

function dueKind(ageMs: number, plan: string): TrialEmailKind | null {
  const d = ageMs / DAY;
  if (d >= 2 && d < 4) return "trial_tips";
  if (d >= TRIAL_DAYS - 1 && d < TRIAL_DAYS && plan === "trial") return "trial_ending";
  if (d >= TRIAL_DAYS && d < TRIAL_DAYS + 2 && plan === "free") return "trial_ended";
  return null;
}

type UserRow = { id: string; email: string; name: string | null; createdAt: string };

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ error: "CRON_SECRET not set" }, { status: 503 });
  if (!authorized(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const dryRun = new URL(request.url).searchParams.get("dry") === "1";
  const now = Date.now();

  let users: UserRow[];
  try {
    users = (await sql`
      SELECT u.id, u.email, u.name, u."createdAt"
      FROM "user" u
      LEFT JOIN email_prefs p ON p."userId" = u.id
      WHERE u."createdAt" > now() - interval '10 days'
        AND p.unsubscribed_at IS NULL
        AND u.email IS NOT NULL
    `) as UserRow[];
  } catch (err) {
    // email_log / email_prefs not created yet (migration not run): do nothing.
    if ((err as { code?: string })?.code === "42P01") {
      return Response.json({ ok: false, reason: "migration 2026-12-13_email_log.sql not run" });
    }
    throw err;
  }

  const results: { kind: TrialEmailKind; sent: boolean }[] = [];
  for (const u of users) {
    const trialStart = Math.max(new Date(u.createdAt).getTime(), LIMITS_START);
    const status = await planStatus(u.id);
    if (status.plan === "unlimited" || status.plan === "plus" || status.plan === "pro") continue;
    const kind = dueKind(now - trialStart, status.plan);
    if (!kind) continue;

    const already = (await sql`
      SELECT 1 FROM email_log WHERE "userId" = ${u.id} AND kind = ${kind}
    `) as unknown[];
    if (already.length) continue;

    const listened = ((await sql`
      SELECT 1 FROM narrations WHERE "userId" = ${u.id} LIMIT 1
    `) as unknown[]).length > 0;

    if (dryRun) {
      results.push({ kind, sent: false });
      continue;
    }
    // Log first so a retry of this run can never send the same email twice.
    const claimed = (await sql`
      INSERT INTO email_log ("userId", kind) VALUES (${u.id}, ${kind})
      ON CONFLICT DO NOTHING RETURNING 1
    `) as unknown[];
    if (!claimed.length) continue;
    const sent = await sendTrialEmail(kind, u, {
      listened,
      lang: await emailLang(u.id),
      remainingSeconds: status.remainingSeconds ?? 0,
    });
    if (!sent) await sql`DELETE FROM email_log WHERE "userId" = ${u.id} AND kind = ${kind}`;
    results.push({ kind, sent });
  }

  const count = (k: TrialEmailKind) => results.filter((r) => r.kind === k).length;
  return Response.json({
    ok: true,
    dryRun,
    checked: users.length,
    trial_tips: count("trial_tips"),
    trial_ending: count("trial_ending"),
    trial_ended: count("trial_ended"),
    failed: results.filter((r) => !r.sent && !dryRun).length,
  });
}
