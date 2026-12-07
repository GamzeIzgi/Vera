import { getUserId } from "@/app/api/utils/authUser";
import { planStatus } from "@/app/api/utils/plan";
import { RevenueCatError, syncAppStore } from "@/app/api/utils/app-store";

// POST /api/billing/app-store/sync — the app calls this right after a purchase or
// "Restore purchases": re-reads the user's App Store subscription from RevenueCat.
// Returns the updated plan status (same shape as GET /api/usage).
export async function POST() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await syncAppStore(userId);
    return Response.json(await planStatus(userId));
  } catch (e) {
    console.error("POST /api/billing/app-store/sync error", e);
    const message =
      e instanceof RevenueCatError ? e.message : "Your purchase could not be checked. Try Restore purchases.";
    return Response.json({ error: message }, { status: 502 });
  }
}
