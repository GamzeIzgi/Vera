import { timingSafeEqual } from "crypto";
import sql from "@/app/api/utils/sql";
import { unsubscribeToken } from "@/lib/trial-emails";

// GET  /api/email/unsubscribe?u=<user id>&t=<token>  — the link in the trial emails
// POST same URL — one-click unsubscribe from the mail app (List-Unsubscribe-Post)
function valid(u: string | null, t: string | null): u is string {
  if (!u || !t) return false;
  const a = Buffer.from(t);
  const b = Buffer.from(unsubscribeToken(u));
  return a.length === b.length && timingSafeEqual(a, b);
}

async function unsubscribe(request: Request): Promise<boolean> {
  const url = new URL(request.url);
  const u = url.searchParams.get("u");
  if (!valid(u, url.searchParams.get("t"))) return false;
  await sql`
    INSERT INTO email_prefs ("userId", unsubscribed_at) VALUES (${u}, now())
    ON CONFLICT ("userId") DO UPDATE SET unsubscribed_at = now()
  `;
  return true;
}

const page = (title: string, body: string) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | HeyVera</title></head>
<body style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:64px auto;padding:0 20px;color:#0d1322;line-height:1.55">
<h1 style="font-size:22px">${title}</h1><p>${body}</p><p><a href="https://heyvera.live" style="color:#0d1322">heyvera.live</a></p></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } }
  );

export async function GET(request: Request) {
  const ok = await unsubscribe(request).catch(() => false);
  return ok
    ? page("You're unsubscribed", "You won't get any more tips or reminders from HeyVera. Your account and library stay as they are.")
    : page("This link didn't work", "Please write to info@heyvera.live and we'll take you off the list.");
}

export async function POST(request: Request) {
  const ok = await unsubscribe(request).catch(() => false);
  return Response.json({ ok }, { status: ok ? 200 : 400 });
}
