import { getUserId } from "@/app/api/utils/authUser";
import { planStatus } from "@/app/api/utils/plan";

// GET /api/usage — the user's plan and how much new audio is left.
export async function GET() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await planStatus(userId));
  } catch (e) {
    console.error("GET /api/usage error", e);
    return Response.json({ error: "Could not load usage" }, { status: 500 });
  }
}
