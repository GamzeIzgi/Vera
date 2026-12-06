import { verifyWebhook } from "@/lib/stripe";
import { syncSubscription } from "@/app/api/utils/billing";

// POST /api/billing/webhook — Stripe events. Signed with STRIPE_WEBHOOK_SECRET.
// Listens for: checkout.session.completed, customer.subscription.created / updated /
// deleted. Each one re-reads the subscription from Stripe and saves it.
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Webhook not configured" }, { status: 503 });
  const payload = await request.text();
  if (!verifyWebhook(payload, request.headers.get("stripe-signature"), secret)) {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }
  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, any> } };
  try {
    const obj = event.data.object;
    if (event.type === "checkout.session.completed" && obj.mode === "subscription" && obj.subscription) {
      await syncSubscription(String(obj.subscription));
    } else if (event.type.startsWith("customer.subscription.")) {
      await syncSubscription(String(obj.id));
    }
    return Response.json({ received: true });
  } catch (e) {
    console.error("Stripe webhook error", event.type, e);
    // 500 → Stripe retries later.
    return Response.json({ error: "Webhook handling failed" }, { status: 500 });
  }
}
