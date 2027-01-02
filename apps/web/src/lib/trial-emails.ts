/**
 * HeyVera — the three emails of the trial week, sent by the daily job
 * /api/cron/trial-emails:
 *   trial_tips    day 2-4   tips (or a nudge to start, if nothing was listened to yet)
 *   trial_ending  day 6-7   "your trial ends tomorrow", only while still on the trial
 *   trial_ended   day 7-9   "you still have 30 free minutes a month", only if not paid
 * In the person's language (email_prefs.lang, see email-lang.ts), English if unknown.
 * Each email goes at most once per person (email_log) and never after "unsubscribe".
 */
import { createHmac } from 'crypto';
import { translator, type Lang } from '@/i18n/core';
import { dictFor } from '@/i18n/dict';
import { sendEmail } from './email';
import { emailBody, SITE } from './email-layout';
import { EMAIL_TEXTS } from './email-texts';

export type TrialEmailKind = 'trial_tips' | 'trial_ending' | 'trial_ended';

export function unsubscribeToken(userId: string): string {
  const secret = process.env.BETTER_AUTH_SECRET || '';
  return createHmac('sha256', secret).update(`unsubscribe:${userId}`).digest('hex').slice(0, 32);
}

export function unsubscribeUrl(userId: string): string {
  return `${SITE}/api/email/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;
}

function fmtHours(sec: number, lang: Lang): string {
  const { t } = translator(lang, dictFor(lang));
  const minutes = Math.round(sec / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return t('{m} min', { m });
  return m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h });
}

export function trialEmail(
  kind: TrialEmailKind,
  user: { id: string; email: string; name?: string | null },
  o: { listened: boolean; remainingSeconds: number; lang?: Lang }
) {
  const lang = o.lang ?? 'en';
  const t = EMAIL_TEXTS[lang];
  const utm = `utm_source=email&utm_campaign=${kind}`;
  const library = `${SITE}/library?${utm}`;
  const plans = `${SITE}/account?${utm}`;
  const content: { subject: string; paragraphs: string[]; button: [string, string] } =
    kind === 'trial_tips'
      ? o.listened
        ? { subject: t.t_subj, paragraphs: [t.t1, t.t2, t.t3, t.t4], button: [t.t_btn, library] }
        : { subject: t.n_subj, paragraphs: [t.n1, t.n2, t.n3], button: [t.n_btn, library] }
      : kind === 'trial_ending'
        ? {
            subject: t.e_subj,
            paragraphs: [t.e1.replace('{time}', fmtHours(o.remainingSeconds, lang)), t.e2, t.e3],
            button: [t.p_btn, plans],
          }
        : { subject: t.d_subj, paragraphs: [t.d1, t.d2], button: [t.p_btn, plans] };
  return {
    subject: content.subject,
    ...emailBody({
      lang,
      t,
      user,
      paragraphs: content.paragraphs,
      button: content.button,
      because: t.because,
      unsubscribe: unsubscribeUrl(user.id),
    }),
  };
}

export async function sendTrialEmail(
  kind: TrialEmailKind,
  user: { id: string; email: string; name?: string | null },
  o: { listened: boolean; remainingSeconds: number; lang?: Lang }
): Promise<boolean> {
  return sendEmail({
    to: user.email,
    ...trialEmail(kind, user, o),
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl(user.id)}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}
