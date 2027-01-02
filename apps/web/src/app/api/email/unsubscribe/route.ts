import { timingSafeEqual } from "crypto";
import sql from "@/app/api/utils/sql";
import { emailLang, requestLang } from "@/lib/email-lang";
import { EMAIL_TEXTS } from "@/lib/email-texts";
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

const page = (lang: string, title: string, body: string) =>
  new Response(
    `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | HeyVera</title></head>
<body style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:64px auto;padding:0 20px;color:#0d1322;line-height:1.55">
<h1 style="font-size:22px">${title}</h1><p>${body}</p><p><a href="https://heyvera.live" style="color:#0d1322">heyvera.live</a></p></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } }
  );

export async function GET(request: Request) {
  const ok = await unsubscribe(request).catch(() => false);
  const u = new URL(request.url).searchParams.get("u");
  const lang = ok && u ? await emailLang(u) : requestLang(request.headers);
  const t = EMAIL_TEXTS[lang];
  return ok ? page(lang, t.u_t, t.u_b) : page(lang, t.f_t, t.f_b);
}

export async function POST(request: Request) {
  const ok = await unsubscribe(request).catch(() => false);
  return Response.json({ ok }, { status: ok ? 200 : 400 });
}
