// Minimal Stripe REST client (no SDK): form-encoded requests, webhook signature check.
// Vera sells through Stripe Managed Payments (Stripe is the merchant of record).

import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.stripe.com/v1";
// Managed Payments needs a recent API version.
const STRIPE_VERSION = "2026-04-22.dahlia";

// Payments are open when a Stripe key is set. With a *test* key (sk_test_…) only the
// accounts in UNLIMITED_EMAILS see them, so the live site can be tested with test cards
// without other users being able to "subscribe" for free.
export function billingEnabled(email?: string | null): boolean {
  const key = process.env.STRIPE_SECRET_KEY || "";
  if (!key) return false;
  if (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) return true;
  const admins = (process.env.UNLIMITED_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return !!email && admins.includes(email.toLowerCase());
}

type Params = Record<string, unknown>;

// { a: { b: 1 }, items: [{ price: "x" }] } → a[b]=1&items[0][price]=x
function encode(params: Params, prefix = "", out: string[] = []): string[] {
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) {
      v.forEach((item, i) => {
        if (item !== null && typeof item === "object") encode(item as Params, `${key}[${i}]`, out);
        else out.push(`${encodeURIComponent(`${key}[${i}]`)}=${encodeURIComponent(String(item))}`);
      });
    } else if (typeof v === "object") {
      encode(v as Params, key, out);
    } else {
      out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
    }
  }
  return out;
}

export class StripeError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function stripe<T = Record<string, any>>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params: Params = {}
): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  const body = encode(params).join("&");
  const url = method === "GET" && body ? `${API}${path}?${body}` : `${API}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${key}`,
      "stripe-version": STRIPE_VERSION,
      ...(method === "GET" ? {} : { "content-type": "application/x-www-form-urlencoded" }),
    },
    body: method === "GET" ? undefined : body,
  });
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    throw new StripeError(
      data?.error?.message || `Stripe error ${res.status}`,
      res.status,
      data?.error?.code
    );
  }
  return data as T;
}

// Verifies the Stripe-Signature header of a webhook (HMAC-SHA256 over "t.payload").
export function verifyWebhook(payload: string, header: string | null, secret: string, toleranceSec = 300): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i), p.slice(i + 1)];
    })
  ) as Record<string, string>;
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  const signatures = header
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));
  return signatures.some((sig) => {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  });
}
