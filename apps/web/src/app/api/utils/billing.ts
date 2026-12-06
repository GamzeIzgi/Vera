// Paid plans with Stripe (Vera v1.4). Products and prices are created in Stripe on first
// use (fixed product ids, price lookup keys), so no manual setup in the Dashboard is
// needed. Stripe Managed Payments is the merchant of record: it adds/handles VAT, so the
// prices here are final prices ("tax inclusive").

import sql from "./sql";
import { stripe, StripeError } from "@/lib/stripe";

export type PaidPlan = "plus" | "pro";
export type Interval = "month" | "year";

// Cents (EUR)
const PRICES: Record<PaidPlan, Record<Interval, number>> = {
  plus: { month: 799, year: 5900 },
  pro: { month: 1499, year: 11900 },
};
const PRODUCT_NAMES: Record<PaidPlan, string> = { plus: "Vera Plus", pro: "Vera Pro" };
// Software as a service (SaaS), personal use: eligible for Managed Payments.
const TAX_CODE = "txcd_10103000";

export const isPaidPlan = (v: unknown): v is PaidPlan => v === "plus" || v === "pro";
export const isInterval = (v: unknown): v is Interval => v === "month" || v === "year";

const productId = (plan: PaidPlan) => `vera_${plan}`;
const lookupKey = (plan: PaidPlan, interval: Interval) => `vera_${plan}_${interval}`;

async function ensureProduct(plan: PaidPlan): Promise<string> {
  const id = productId(plan);
  try {
    await stripe("GET", `/products/${id}`);
  } catch (e) {
    if (!(e instanceof StripeError) || e.status !== 404) throw e;
    await stripe("POST", "/products", {
      id,
      name: PRODUCT_NAMES[plan],
      tax_code: TAX_CODE,
      metadata: { vera_plan: plan },
    });
  }
  return id;
}

export async function ensurePrice(plan: PaidPlan, interval: Interval): Promise<string> {
  const key = lookupKey(plan, interval);
  const found = await stripe<{ data: { id: string }[] }>("GET", "/prices", {
    lookup_keys: [key],
    active: true,
  });
  if (found.data[0]) return found.data[0].id;
  const product = await ensureProduct(plan);
  const price = await stripe<{ id: string }>("POST", "/prices", {
    product,
    currency: "eur",
    unit_amount: PRICES[plan][interval],
    recurring: { interval },
    lookup_key: key,
    tax_behavior: "inclusive",
    metadata: { vera_plan: plan, vera_interval: interval },
  });
  return price.id;
}

export interface BillingRow {
  userId: string;
  stripe_customer_id: string;
  stripe_subscription_id: string | null;
  plan: PaidPlan | null;
  billing_interval: Interval | null;
  status: string | null;
  cancel_at_period_end: boolean | null;
  current_period_start: string | null;
  current_period_end: string | null;
}

export async function billingRow(userId: string): Promise<BillingRow | null> {
  try {
    const rows = (await sql`SELECT * FROM billing WHERE "userId" = ${userId}`) as unknown as BillingRow[];
    return rows[0] ?? null;
  } catch (e) {
    // Table not created yet (migration not run): treat as no subscription.
    if ((e as { code?: string }).code === "42P01") return null;
    throw e;
  }
}

export async function ensureCustomer(userId: string, email: string, name?: string | null) {
  const row = await billingRow(userId);
  if (row) return row.stripe_customer_id;
  const customer = await stripe<{ id: string }>("POST", "/customers", {
    email,
    name: name || undefined,
    metadata: { userId },
  });
  await sql`
    INSERT INTO billing ("userId", stripe_customer_id) VALUES (${userId}, ${customer.id})
    ON CONFLICT ("userId") DO NOTHING
  `;
  const again = await billingRow(userId);
  return again!.stripe_customer_id;
}

// A subscription counts while Stripe still bills it (past_due keeps access while Stripe
// retries the card).
export const ACTIVE_STATUSES = ["active", "trialing", "past_due"];

type StripeSubscription = {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end?: boolean;
  metadata?: Record<string, string>;
  current_period_start?: number;
  current_period_end?: number;
  items?: {
    data: {
      current_period_start?: number;
      current_period_end?: number;
      price?: { lookup_key?: string | null; product?: string; recurring?: { interval?: string } };
    }[];
  };
};

// Saves a subscription from Stripe (webhook or after checkout) into the billing table.
export async function syncSubscription(subscriptionId: string) {
  const sub = await stripe<StripeSubscription>("GET", `/subscriptions/${subscriptionId}`);
  const item = sub.items?.data?.[0];
  const product = String(item?.price?.product ?? "");
  const plan: PaidPlan | null = product === "vera_pro" ? "pro" : product === "vera_plus" ? "plus" : null;
  const interval = item?.price?.recurring?.interval === "year" ? "year" : "month";
  const start = item?.current_period_start ?? sub.current_period_start;
  const end = item?.current_period_end ?? sub.current_period_end;
  const toIso = (s?: number) => (s ? new Date(s * 1000).toISOString() : null);

  // Find the user: subscription metadata, else the customer row.
  let userId = sub.metadata?.userId || null;
  if (!userId) {
    const rows = (await sql`
      SELECT "userId" FROM billing WHERE stripe_customer_id = ${sub.customer}
    `) as unknown as { userId: string }[];
    userId = rows[0]?.userId ?? null;
  }
  if (!userId) {
    console.warn("syncSubscription: no user for", sub.id, sub.customer);
    return;
  }
  await sql`
    INSERT INTO billing ("userId", stripe_customer_id, stripe_subscription_id, plan, billing_interval,
                         status, cancel_at_period_end, current_period_start, current_period_end, updated_at)
    VALUES (${userId}, ${sub.customer}, ${sub.id}, ${plan}, ${interval}, ${sub.status},
            ${!!sub.cancel_at_period_end}, ${toIso(start)}, ${toIso(end)}, now())
    ON CONFLICT ("userId") DO UPDATE SET
      stripe_customer_id = EXCLUDED.stripe_customer_id,
      stripe_subscription_id = EXCLUDED.stripe_subscription_id,
      plan = EXCLUDED.plan,
      billing_interval = EXCLUDED.billing_interval,
      status = EXCLUDED.status,
      cancel_at_period_end = EXCLUDED.cancel_at_period_end,
      current_period_start = EXCLUDED.current_period_start,
      current_period_end = EXCLUDED.current_period_end,
      updated_at = now()
  `;
}
