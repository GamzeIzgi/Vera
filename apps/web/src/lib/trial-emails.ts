/**
 * HeyVera — the three emails of the trial week, sent by the daily job
 * /api/cron/trial-emails:
 *   trial_tips    day 2-4   tips (or a nudge to start, if nothing was listened to yet)
 *   trial_ending  day 6-7   "your trial ends tomorrow", only while still on the trial
 *   trial_ended   day 7-9   "you still have 30 free minutes a month", only if not paid
 * Each email goes at most once per person (email_log) and never after "unsubscribe".
 */
import { createHmac } from 'crypto';
import { sendEmail } from './email';

export type TrialEmailKind = 'trial_tips' | 'trial_ending' | 'trial_ended';

const SITE = 'https://heyvera.live';

export function unsubscribeToken(userId: string): string {
  const secret = process.env.BETTER_AUTH_SECRET || '';
  return createHmac('sha256', secret).update(`unsubscribe:${userId}`).digest('hex').slice(0, 32);
}

export function unsubscribeUrl(userId: string): string {
  return `${SITE}/api/email/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function firstName(name: string | null | undefined, email: string): string | null {
  const n = (name ?? '').trim();
  if (!n || n === email.split('@')[0] || n.toLowerCase() === 'user') return null;
  return n.split(/\s+/)[0];
}

const fmtHours = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h === 0) return `${m} minutes`;
  return m ? `${h} h ${m} min` : `${h} hours`;
};

type Content = { subject: string; paragraphs: string[]; button: [string, string] };

function content(kind: TrialEmailKind, o: { listened: boolean; remainingSeconds: number }): Content {
  const utm = `utm_source=email&utm_campaign=${kind}`;
  if (kind === 'trial_tips') {
    if (!o.listened)
      return {
        subject: 'Your first listen takes one minute',
        paragraphs: [
          "You haven't listened to anything yet, so here is the quickest way to start.",
          'Open HeyVera, add any PDF or a photo of a printed page, choose Explain and press play. The first part starts in moments.',
          'Not sure what to try? A long work report, your lecture slides, or an article you saved for later.',
        ],
        button: ['Add your first document', `${SITE}/library?${utm}`],
      };
    return {
      subject: '3 ways to get more out of HeyVera',
      paragraphs: [
        '<strong>Pick only the pages you need.</strong> Hear pages 12 to 18 of a long report and nothing else.',
        '<strong>Try Abstract before a meeting.</strong> The main message and the numbers that matter, in five minutes.',
        '<strong>Listen in another language.</strong> Hear a German or French document in English, or the other way round.',
      ],
      button: ['Open your library', `${SITE}/library?${utm}`],
    };
  }
  if (kind === 'trial_ending')
    return {
      subject: 'Your HeyVera trial ends tomorrow',
      paragraphs: [
        `Your free trial week ends tomorrow. You still have <strong>${fmtHours(o.remainingSeconds)}</strong> of new audio to use.`,
        'After that you keep 30 free minutes every month. If you listen more, Plus gives you 8 hours a month and the two-host podcast.',
        'Everything you already made stays in your library, and listening again is always free.',
      ],
      button: ['See the plans', `${SITE}/account?${utm}`],
    };
  return {
    subject: 'You still have 30 free minutes every month',
    paragraphs: [
      'Your trial week is over, and your HeyVera account stays free: 30 minutes of new audio every month, and everything in your library to listen to again.',
      'If you need more, Plus gives you 8 hours a month, the two-host podcast and scanned documents up to 30 pages.',
    ],
    button: ['See the plans', `${SITE}/account?${utm}`],
  };
}

export async function sendTrialEmail(
  kind: TrialEmailKind,
  user: { id: string; email: string; name?: string | null },
  o: { listened: boolean; remainingSeconds: number }
): Promise<boolean> {
  const c = content(kind, o);
  const who = firstName(user.name, user.email);
  const hi = who ? `Hi ${who},` : 'Hi there,';
  const unsub = unsubscribeUrl(user.id);
  const strip = (h: string) => h.replace(/<[^>]+>/g, '');

  const text = [
    hi,
    '',
    ...c.paragraphs.flatMap((p) => [strip(p), '']),
    `${c.button[0]}: ${c.button[1]}`,
    '',
    'The HeyVera team',
    '',
    `Unsubscribe from these emails: ${unsub}`,
    `Privacy: ${SITE}/privacy · Legal notice: ${SITE}/impressum`,
  ].join('\n');

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f4f6f9;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f9;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#0d1322;">
<tr><td style="padding:28px 28px 8px;"><div style="font-size:20px;font-weight:800;">HeyVera</div></td></tr>
<tr><td style="padding:8px 28px 0;font-size:16px;line-height:1.55;">
<p style="margin:0 0 14px;">${esc(hi)}</p>
${c.paragraphs.map((p) => `<p style="margin:0 0 14px;">${p}</p>`).join('')}
<p style="margin:8px 0 22px;"><a href="${c.button[1]}" style="display:inline-block;background:#0d1322;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;">${c.button[0]}</a></p>
<p style="margin:0 0 26px;">The HeyVera team</p>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid #e6e9ef;font-size:12px;line-height:1.5;color:#7a849a;">
You get this email because you have a HeyVera account.
<a href="${unsub}" style="color:#7a849a;">Unsubscribe from these emails</a>.<br>
<a href="${SITE}/privacy" style="color:#7a849a;">Privacy</a> · <a href="${SITE}/impressum" style="color:#7a849a;">Legal notice</a>
</td></tr>
</table></td></tr></table></body></html>`;

  return sendEmail({
    to: user.email,
    subject: c.subject,
    html,
    text,
    headers: {
      'List-Unsubscribe': `<${unsub}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}
