/**
 * End of the app's Google sign-in (see /account/mobile-social). Sends the session
 * token back to the app through its own address, heyvera://auth, which the
 * system's sign-in sheet hands only to the app that opened it. The app checks
 * that "state" matches the value it started with.
 */
import { auth } from "@/lib/auth";

const APP_RETURN = "heyvera://auth";

function back(params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  return new Response(null, {
    status: 302,
    headers: { Location: `${APP_RETURN}?${qs}`, "Cache-Control": "no-store" },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(state)) {
    return Response.json({ error: "Invalid sign-in request" }, { status: 400 });
  }
  const error = url.searchParams.get("error");
  if (error) return back({ state, error });

  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user || !session?.session) return back({ state, error: "no_session" });
  return back({ state, token: session.session.token });
}
