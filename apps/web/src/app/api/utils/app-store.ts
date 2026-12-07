// Subscriptions bought in the iPhone app (HeyVera v2.3). Apple handles the payment;
// RevenueCat keeps track of it. We read the user's state from RevenueCat's REST API
// (after a purchase or restore in the app, and whenever RevenueCat's webhook fires)
// and save it in app_store_subscriptions, which planStatus() reads.
//
// RevenueCat setup: entitlements "plus" and "pro"; the app logs in with our user id,
// so RevenueCat's app_user_id is our user id.
// Vercel: REVENUECAT_SECRET_KEY (secret API key, sk_…), REVENUECAT_WEBHOOK_AUTH
// (the Authorization header value set on the RevenueCat webhook).

import sql from "./sql";
import type { Interval, PaidPlan } from "./billing";

export interface AppStoreRow {
  userId: string;
  plan: PaidPlan | null;
  billing_interval: Interval | null;
  product_id: string | null;
  store: string | null;
  period_start: string | null;
  expires_at: string | null;
  will_renew: boolean | null;
}

export async function appStoreRow(userId: string): Promise<AppStoreRow | null> {
  try {
    const rows = (await sql`
      SELECT * FROM app_store_subscriptions WHERE "userId" = ${userId}
    `) as unknown as AppStoreRow[];
    return rows[0] ?? null;
  } catch (e) {
    // Table not created yet (migration not run): treat as no subscription.
    if ((e as { code?: string }).code === "42P01") return null;
    throw e;
  }
}

export const appStoreActive = (row: AppStoreRow | null, now = new Date()): row is AppStoreRow =>
  !!row?.plan && !!row.expires_at && new Date(row.expires_at) > now;

type Entitlement = {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
  product_identifier: string;
  purchase_date: string;
};
type Subscription = {
  expires_date: string | null;
  purchase_date: string;
  store?: string;
  unsubscribe_detected_at?: string | null;
  refunded_at?: string | null;
};

export class RevenueCatError extends Error {}

/** Reads the user's subscription from RevenueCat and saves it. Returns the saved row. */
export async function syncAppStore(userId: string): Promise<AppStoreRow | null> {
  const key = process.env.REVENUECAT_SECRET_KEY;
  if (!key) throw new RevenueCatError("In-app purchases are not set up on the server yet.");
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new RevenueCatError(`RevenueCat answered ${res.status}`);
  const data = (await res.json()) as {
    subscriber?: {
      entitlements?: Record<string, Entitlement>;
      subscriptions?: Record<string, Subscription>;
    };
  };
  const ents = data.subscriber?.entitlements ?? {};
  const subs = data.subscriber?.subscriptions ?? {};
  const now = Date.now();
  const endOf = (e: Entitlement) =>
    Math.max(
      e.expires_date ? Date.parse(e.expires_date) : Infinity,
      e.grace_period_expires_date ? Date.parse(e.grace_period_expires_date) : 0
    );

  // Pro wins over Plus; otherwise the entitlement that ends last (for the record).
  const candidates = (["pro", "plus"] as PaidPlan[])
    .filter((p) => ents[p])
    .map((p) => ({ plan: p, ent: ents[p], end: endOf(ents[p]) }));
  const pick = candidates.find((x) => x.end > now) ?? candidates.sort((a, b) => b.end - a.end)[0];
  if (!pick) {
    // No Plus/Pro on this account any more (e.g. moved to another account): end access.
    await sql`
      UPDATE app_store_subscriptions SET expires_at = LEAST(expires_at, now()), will_renew = false,
        updated_at = now()
      WHERE "userId" = ${userId}
    `;
    return appStoreRow(userId);
  }

  const sub = subs[pick.ent.product_identifier];
  const product = pick.ent.product_identifier;
  const interval: Interval = /year|annual/i.test(product) ? "year" : "month";
  const expires = isFinite(pick.end) ? new Date(pick.end).toISOString() : "9999-12-31T00:00:00Z";
  const start = sub?.purchase_date || pick.ent.purchase_date;
  const refunded = !!sub?.refunded_at;
  const willRenew = !sub?.unsubscribe_detected_at && !refunded;

  await sql`
    INSERT INTO app_store_subscriptions
      ("userId", plan, billing_interval, product_id, store, period_start, expires_at, will_renew, updated_at)
    VALUES (${userId}, ${pick.plan}, ${interval}, ${product}, ${sub?.store ?? "app_store"},
            ${start}, ${refunded ? new Date(now).toISOString() : expires}, ${willRenew}, now())
    ON CONFLICT ("userId") DO UPDATE SET
      plan = EXCLUDED.plan, billing_interval = EXCLUDED.billing_interval,
      product_id = EXCLUDED.product_id, store = EXCLUDED.store,
      period_start = EXCLUDED.period_start, expires_at = EXCLUDED.expires_at,
      will_renew = EXCLUDED.will_renew, updated_at = now()
  `;
  return appStoreRow(userId);
}
