import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import { deleteDocuments, removeFiles } from "@/app/api/utils/cleanup";
import { auth } from "@/lib/auth";
import { stripe } from "@/lib/stripe";
import { billingRow } from "@/app/api/utils/billing";

export const maxDuration = 300;

// DELETE /api/account — deletes the signed-in user's account and everything in it:
// documents, narrations, listening progress, stored files (uploads, images, audio),
// sign-in sessions and linked sign-in accounts (e.g. Google). Required by the App
// Store (guideline 5.1.1(v)). Body: { confirm: "DELETE" }.
export async function DELETE(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { confirm?: string };
  if (body.confirm !== "DELETE") {
    return Response.json({ error: 'Type DELETE to confirm.' }, { status: 400 });
  }
  try {
    const docs = (await sql`
      SELECT id FROM documents WHERE "userId" = ${userId}
    `) as unknown as { id: string }[];
    await deleteDocuments(docs.map((d) => d.id));

    // Narrations whose document is already gone (should not exist, but be thorough).
    const leftover = (await sql`
      SELECT s.audio_url FROM narration_segments s
      JOIN narrations n ON n.id = s."narrationId"
      WHERE n."userId" = ${userId} AND s.audio_url IS NOT NULL
    `) as unknown as { audio_url: string }[];
    await sql`DELETE FROM playback_progress WHERE "userId" = ${userId}`;
    await sql`
      DELETE FROM narration_segments
      WHERE "narrationId" IN (SELECT id FROM narrations WHERE "userId" = ${userId})
    `;
    await sql`DELETE FROM narrations WHERE "userId" = ${userId}`;
    await removeFiles(leftover.map((r) => r.audio_url));

    // A running subscription is cancelled right away, so the person is not charged again.
    const bill = await billingRow(userId);
    if (bill?.stripe_subscription_id && bill.status && bill.status !== "canceled") {
      try {
        await stripe("DELETE", `/subscriptions/${bill.stripe_subscription_id}`);
      } catch (e) {
        console.error("Could not cancel subscription on account deletion", e);
        return Response.json(
          {
            error:
              "Your subscription could not be cancelled, so the account was not deleted. Cancel it under Manage subscription, then try again, or contact us.",
          },
          { status: 502 }
        );
      }
    }
    if (bill) await sql`DELETE FROM billing WHERE "userId" = ${userId}`;

    // Sign-in data: sessions, linked accounts and the user (Better Auth's own tables).
    const ctx = await auth.$context;
    await ctx.internalAdapter.deleteUser(userId);

    // Which emails were sent, and the language of the emails.
    try {
      await sql`DELETE FROM email_log WHERE "userId" = ${userId}`;
      await sql`DELETE FROM email_prefs WHERE "userId" = ${userId}`;
    } catch (e) {
      console.error("Could not remove email records on account deletion", e);
    }

    return Response.json({ ok: true });
  } catch (e) {
    console.error("DELETE /api/account error", e);
    return Response.json(
      { error: "The account could not be deleted. Please try again or contact us." },
      { status: 500 }
    );
  }
}
