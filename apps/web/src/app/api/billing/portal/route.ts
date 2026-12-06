import { getUserId } from "@/app/api/utils/authUser";
import { stripe } from "@/lib/stripe";
import { planStatus } from "@/app/api/utils/plan";
import { billingRow } from "@/app/api/utils/billing";

// POST /api/billing/portal → { url } of the Stripe customer portal (change plan, card,
// invoices, cancel).
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await planStatus(userId)).billing.enabled)
    return Response.json({ error: "Payments are not available yet." }, { status: 503 });
  try {
    const row = await billingRow(userId);
    if (!row) return Response.json({ error: "No subscription found." }, { status: 404 });
    const origin = process.env.APP_URL || new URL(request.url).origin;
    const session = await stripe<{ url: string }>("POST", "/billing_portal/sessions", {
      customer: row.stripe_customer_id,
      return_url: `${origin}/account`,
    });
    return Response.json({ url: session.url });
  } catch (e) {
    console.error("POST /api/billing/portal error", e);
    return Response.json(
      { error: "The subscription page could not be opened. Please try again." },
      { status: 500 }
    );
  }
}
