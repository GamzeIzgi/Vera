import { getUserId } from "@/app/api/utils/authUser";
import { auth } from "@/lib/auth";
import { stripe } from "@/lib/stripe";
import { planStatus } from "@/app/api/utils/plan";
import {
  ACTIVE_STATUSES,
  billingRow,
  ensureCustomer,
  ensurePrice,
  isInterval,
  isPaidPlan,
} from "@/app/api/utils/billing";

// POST /api/billing/checkout — { plan: "plus"|"pro", interval: "month"|"year" }
// → { url } of a Stripe Checkout page (Managed Payments: Stripe is the merchant of record).
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const status = await planStatus(userId);
  if (!status.billing.enabled)
    return Response.json({ error: "Payments are not available yet." }, { status: 503 });
  if (status.billing.store === "app_store")
    return Response.json(
      { error: "Your subscription was bought in the HeyVera iPhone app. Change it in iPhone Settings → Subscriptions." },
      { status: 409 }
    );

  const body = (await request.json().catch(() => ({}))) as { plan?: unknown; interval?: unknown };
  if (!isPaidPlan(body.plan) || !isInterval(body.interval))
    return Response.json({ error: "Choose a plan and a billing period." }, { status: 400 });

  try {
    const existing = await billingRow(userId);
    if (existing?.status && ACTIVE_STATUSES.includes(existing.status)) {
      return Response.json(
        { error: "You already have a subscription. Use Manage subscription to change it." },
        { status: 409 }
      );
    }
    const ctx = await auth.$context;
    const user = (await ctx.internalAdapter.findUserById(userId)) as {
      email: string;
      name?: string;
    } | null;
    if (!user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const customer = await ensureCustomer(userId, user.email, user.name);
    const price = await ensurePrice(body.plan, body.interval);
    const origin = process.env.APP_URL || new URL(request.url).origin;
    const session = await stripe<{ url: string }>("POST", "/checkout/sessions", {
      mode: "subscription",
      customer,
      client_reference_id: userId,
      line_items: [{ price, quantity: 1 }],
      managed_payments: { enabled: true },
      subscription_data: { metadata: { userId, vera_plan: body.plan } },
      success_url: `${origin}/account?checkout=success`,
      cancel_url: `${origin}/account?checkout=cancelled`,
    });
    return Response.json({ url: session.url });
  } catch (e) {
    console.error("POST /api/billing/checkout error", e);
    return Response.json(
      { error: "The payment page could not be opened. Please try again." },
      { status: 500 }
    );
  }
}
