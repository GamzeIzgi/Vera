import { getUserId } from "@/app/api/utils/authUser";
import { planStatus } from "@/app/api/utils/plan";
import { rememberEmailLang, requestLang } from "@/lib/email-lang";
import { after } from "next/server";

// GET /api/usage — the user's plan and how much new audio is left.
export async function GET(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  // Both the website and the app ask this on opening: a good moment to keep the language
  // of the emails up to date.
  after(() => rememberEmailLang(userId, requestLang(request.headers)));
  try {
    return Response.json(await planStatus(userId));
  } catch (e) {
    console.error("GET /api/usage error", e);
    return Response.json({ error: "Could not load usage" }, { status: 500 });
  }
}
