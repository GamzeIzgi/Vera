/**
 * HeyVera — the welcome email sent once, right after an account is created, in the
 * language the person signed up in.
 * A copy goes to info@heyvera.live (blind copy, so the address list stays private).
 */
import type { Lang } from "@/i18n/core";
import { sendEmail } from "./email";
import { emailBody, SITE } from "./email-layout";
import { EMAIL_TEXTS } from "./email-texts";

const COPY_TO = process.env.WELCOME_EMAIL_COPY_TO || "info@heyvera.live";

export function welcomeEmail(user: { email: string; name?: string | null }, lang: Lang = "en") {
  const t = EMAIL_TEXTS[lang];
  return {
    subject: t.w_subj,
    ...emailBody({
      lang,
      t,
      user,
      before: [t.w_intro],
      steps: [
        [t.w1t, t.w1d],
        [t.w2t, t.w2d],
        [t.w3t, t.w3d],
      ],
      paragraphs: [t.w_trial],
      button: [t.w_btn, `${SITE}/library?utm_source=email&utm_campaign=welcome`],
      after: [t.w_fb],
      because: t.because_w,
    }),
  };
}

export async function sendWelcomeEmail(user: { email: string; name?: string | null }, lang: Lang = "en") {
  if (!user.email) return;
  await sendEmail({ to: user.email, bcc: COPY_TO ? [COPY_TO] : undefined, ...welcomeEmail(user, lang) });
}
