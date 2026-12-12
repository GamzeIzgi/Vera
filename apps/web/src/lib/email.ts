/**
 * HeyVera — sending email through Resend's HTTP API (no SDK needed).
 * Needs RESEND_API_KEY (and a verified heyvera.live domain in Resend). Without the key
 * nothing is sent and nothing fails: the call is logged and skipped.
 */

const FROM = process.env.EMAIL_FROM || 'HeyVera <info@heyvera.live>';
const REPLY_TO = process.env.EMAIL_REPLY_TO || 'info@heyvera.live';

export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  bcc?: string[];
  headers?: Record<string, string>;
};

export async function sendEmail(e: Email): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info('[email] RESEND_API_KEY not set, skipped:', e.subject);
    return false;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: FROM,
        to: [e.to],
        bcc: e.bcc,
        reply_to: REPLY_TO,
        subject: e.subject,
        html: e.html,
        text: e.text,
        headers: e.headers,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      console.error('[email] send failed', res.status, (await res.text()).slice(0, 300));
      return false;
    }
    return true;
  } catch (err) {
    console.error('[email] send error', err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
