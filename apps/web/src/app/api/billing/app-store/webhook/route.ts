import { timingSafeEqual } from "crypto";
import { auth } from "@/lib/auth";
import { syncAppStore } from "@/app/api/utils/app-store";

// POST /api/billing/app-store/webhook — RevenueCat events (purchase, renewal,
// cancellation, expiry, refund, …). RevenueCat sends the Authorization header we set
// in its dashboard (REVENUECAT_WEBHOOK_AUTH). Each event re-reads the user's state.
function authorized(header: string | null, expected: string): boolean {
  if (!header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const expected = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!expected) return Response.json({ error: "Webhook not configured" }, { status: 503 });
  if (!authorized(request.headers.get("authorization"), expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as {
    event?: {
      type?: string;
      app_user_id?: string;
      original_app_user_id?: string;
      aliases?: string[];
      transferred_from?: string[];
      transferred_to?: string[];
    };
  } | null;
  const event = body?.event;
  if (!event || event.type === "TEST") return Response.json({ received: true });

  // Our user ids, not RevenueCat's anonymous ids. A TRANSFER (same Apple ID restored
  // under another HeyVera account) names both sides: re-read every account involved.
  const isOurs = (x: string | undefined): x is string => !!x && !x.startsWith("$RCAnonymousID");
  const ids =
    event.type === "TRANSFER"
      ? [...(event.transferred_from ?? []), ...(event.transferred_to ?? [])].filter(isOurs)
      : [event.app_user_id, event.original_app_user_id, ...(event.aliases ?? [])].filter(isOurs);
  try {
    const ctx = await auth.$context;
    for (const id of new Set(ids)) {
      if (await ctx.internalAdapter.findUserById(id)) {
        await syncAppStore(id);
        if (event.type !== "TRANSFER") break;
      }
    }
    return Response.json({ received: true });
  } catch (e) {
    console.error("RevenueCat webhook error", event.type, e);
    // 500 → RevenueCat retries later.
    return Response.json({ error: "Webhook handling failed" }, { status: 500 });
  }
}
