/**
 * HeyVera — the welcome email sent once, right after an account is created.
 * A copy goes to info@heyvera.live (blind copy, so the address list stays private).
 */
import { sendEmail } from './email';

const SITE = 'https://heyvera.live';
const COPY_TO = process.env.WELCOME_EMAIL_COPY_TO || 'info@heyvera.live';

function firstName(name: string | null | undefined, email: string): string | null {
  const n = (name ?? '').trim();
  if (!n || n === email.split('@')[0] || n.toLowerCase() === 'user') return null;
  return n.split(/\s+/)[0];
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function sendWelcomeEmail(user: { email: string; name?: string | null }) {
  if (!user.email) return;
  const who = firstName(user.name, user.email);
  const hi = who ? `Hi ${who},` : 'Hi there,';
  const library = `${SITE}/library?utm_source=email&utm_campaign=welcome`;

  const steps: [string, string][] = [
    ['Add a document', 'A PDF, Word file, slide deck, web article, or a photo of a printed page.'],
    ['Choose how to listen', 'Read every word, Explain it in plain language, or hear the Abstract in five minutes.'],
    ['Press play', 'The first part starts in moments. Pick only the pages you need.'],
  ];

  const text = [
    hi,
    '',
    'Welcome to HeyVera. Your documents are now something you can listen to.',
    '',
    ...steps.map(([t, d], i) => `${i + 1}. ${t}: ${d}`),
    '',
    'Your first week is a free trial with 3 hours of new audio. After that you keep 30 free minutes every month.',
    '',
    `Start here: ${library}`,
    '',
    "I'd love to hear what you think. Just reply to this email.",
    '',
    'Gamze',
    'HeyVera',
    '',
    `Privacy: ${SITE}/privacy · Legal notice: ${SITE}/impressum`,
  ].join('\n');

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f9;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#0d1322;">
<tr><td style="padding:28px 28px 8px;">
<div style="font-size:20px;font-weight:800;letter-spacing:-0.2px;">HeyVera</div>
</td></tr>
<tr><td style="padding:8px 28px 0;font-size:16px;line-height:1.55;">
<p style="margin:0 0 14px;">${esc(hi)}</p>
<p style="margin:0 0 18px;">Welcome to HeyVera. Your documents are now something you can listen to.</p>
${steps
  .map(
    ([t, d], i) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr>
<td valign="top" style="width:30px;"><div style="width:24px;height:24px;border-radius:12px;background:#85ced1;color:#0d1322;font-weight:700;font-size:13px;line-height:24px;text-align:center;">${i + 1}</div></td>
<td style="font-size:15px;line-height:1.5;"><strong>${t}</strong><br><span style="color:#55607a;">${d}</span></td></tr></table>`
  )
  .join('')}
<p style="margin:18px 0;">Your first week is a <strong>free trial with 3 hours</strong> of new audio. After that you keep 30 free minutes every month.</p>
<p style="margin:0 0 22px;"><a href="${library}" style="display:inline-block;background:#0d1322;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;">Open your library</a></p>
<p style="margin:0 0 6px;">I'd love to hear what you think. Just reply to this email.</p>
<p style="margin:0 0 26px;">Gamze<br><span style="color:#55607a;">HeyVera</span></p>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #e6e9ef;font-size:12px;line-height:1.5;color:#7a849a;">
You get this email because you created a HeyVera account.<br>
<a href="${SITE}/privacy" style="color:#7a849a;">Privacy</a> · <a href="${SITE}/impressum" style="color:#7a849a;">Legal notice</a>
</td></tr>
</table></td></tr></table></body></html>`;

  await sendEmail({
    to: user.email,
    bcc: COPY_TO ? [COPY_TO] : undefined,
    subject: 'Welcome to HeyVera 🎧',
    html,
    text,
  });
}
