import { getUserId } from "@/app/api/utils/authUser";
import { stripe } from "@/lib/stripe";
import { billingRow, syncSubscription } from "@/app/api/utils/billing";

// POST /api/billing/sync — after returning from checkout: reads the newest subscription
// of the user's Stripe customer right away (the webhook may arrive a few seconds later).
export async function POST() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.STRIPE_SECRET_KEY) return Response.json({ ok: false });
  try {
    const row = await billingRow(userId);
    if (!row) return Response.json({ ok: false });
    const list = await stripe<{ data: { id: string }[] }>("GET", "/subscriptions", {
      customer: row.stripe_customer_id,
      status: "all",
      limit: 1,
    });
    if (list.data[0]) await syncSubscription(list.data[0].id);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("POST /api/billing/sync error", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
