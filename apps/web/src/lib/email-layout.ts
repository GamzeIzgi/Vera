/** The look shared by all HeyVera emails: greeting, body, one button, footer. HTML and plain text. */
import type { EmailTexts } from "./email-texts";
import type { Lang } from "@/i18n/core";

export const SITE = "https://heyvera.live";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const bold = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
const plain = (s: string) => s.replace(/\*\*/g, "");

function firstName(name: string | null | undefined, email: string): string | null {
  const n = (name ?? "").trim();
  if (!n || n === email.split("@")[0] || n.toLowerCase() === "user") return null;
  return n.split(/\s+/)[0];
}

export function emailBody(o: {
  lang: Lang;
  t: EmailTexts;
  user: { email: string; name?: string | null };
  before?: string[];
  steps?: [string, string][];
  paragraphs: string[];
  button: [string, string];
  after?: string[];
  because: string;
  unsubscribe?: string;
}): { html: string; text: string } {
  const { t } = o;
  const who = firstName(o.user.name, o.user.email);
  const hi = who ? t.hi.replace("{name}", () => who) : t.hi0;
  const before = o.before ?? [];
  const steps = o.steps ?? [];
  const after = o.after ?? [];

  const text = [
    hi,
    "",
    ...before.flatMap((p) => [plain(p), ""]),
    ...steps.map(([title, body], i) => `${i + 1}. ${title}: ${body}`),
    ...(steps.length ? [""] : []),
    ...o.paragraphs.flatMap((p) => [plain(p), ""]),
    `${o.button[0]}: ${o.button[1]}`,
    "",
    ...after.flatMap((p) => [plain(p), ""]),
    t.team,
    "",
    o.because,
    ...(o.unsubscribe ? [`${t.unsub}: ${o.unsubscribe}`] : []),
    `${t.privacy}: ${SITE}/privacy · ${t.legal}: ${SITE}/impressum`,
  ].join("\n");

  const p = (s: string) => `<p style="margin:0 0 14px;">${bold(s)}</p>`;
  const link = (href: string, label: string) => `<a href="${esc(href)}" style="color:#7a849a;">${esc(label)}</a>`;
  const step = ([title, body]: [string, string], i: number) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr>
<td valign="top" style="width:30px;"><div style="width:24px;height:24px;border-radius:12px;background:#85ced1;color:#0d1322;font-weight:700;font-size:13px;line-height:24px;text-align:center;">${i + 1}</div></td>
<td style="font-size:15px;line-height:1.5;"><strong>${esc(title)}</strong><br><span style="color:#55607a;">${esc(body)}</span></td></tr></table>`;

  const html = `<!doctype html><html lang="${o.lang}"><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f9;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#0d1322;">
<tr><td style="padding:28px 28px 8px;"><div style="font-size:20px;font-weight:800;letter-spacing:-0.2px;">HeyVera</div></td></tr>
<tr><td style="padding:8px 28px 0;font-size:16px;line-height:1.55;">
${p(hi)}
${before.map(p).join("")}
${steps.map(step).join("")}
${o.paragraphs.map(p).join("")}
<p style="margin:8px 0 22px;"><a href="${esc(o.button[1])}" style="display:inline-block;background:#0d1322;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;">${esc(o.button[0])}</a></p>
${after.map(p).join("")}
<p style="margin:0 0 26px;">${esc(t.team)}</p>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #e6e9ef;font-size:12px;line-height:1.5;color:#7a849a;">
${esc(o.because)}${o.unsubscribe ? ` ${link(o.unsubscribe, t.unsub)}.` : ""}<br>
${link(`${SITE}/privacy`, t.privacy)} · ${link(`${SITE}/impressum`, t.legal)}
</td></tr>
</table></td></tr></table></body></html>`;

  return { html, text };
}
