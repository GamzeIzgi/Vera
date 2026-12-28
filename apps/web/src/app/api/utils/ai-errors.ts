// When the AI service (Gemini) fails: what listeners see, and a warning to the owner
// when the cause is ours to fix (credits used up, key refused), not theirs.

import sql from "./sql";
import { sendEmail } from "@/lib/email";

export const BUSY_MESSAGE = "HeyVera is busy right now. Please try again in a few minutes.";

const AI_ERROR = /Gemini (LLM|TTS) error|_API_KEY|API key/i;
// 402: prepaid credits used up. 401/403: key refused or billing off. 429 is a limit (see below).
const OWNER_FIX = /error (401|402|403)\b|credits are depleted|billing|API key not valid|_API_KEY is not set/i;

/** The message for listeners: never Google's raw answer, which can mention billing. */
export function listenerMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return AI_ERROR.test(msg) ? BUSY_MESSAGE : msg;
}

/** Call with the error of any failed AI request. Emails the owner at most every 6 hours. */
export async function warnOwnerIfNeeded(e: unknown): Promise<void> {
  const msg = e instanceof Error ? e.message : String(e);
  if (!AI_ERROR.test(msg)) return;
  // 429 is a limit, not a key or billing problem, even though Google's text says "billing".
  // Only the daily limit of every voice model is worth a warning.
  const daily = /error 429 \(all models, daily limit\)/.test(msg);
  if (/error 429\b/.test(msg) ? !daily : !OWNER_FIX.test(msg)) return;
  try {
    // One row per kind (primary key): its time is moved on, and whoever moves it sends.
    const mine = await sql`
      INSERT INTO email_log ("userId", kind, sent_at) VALUES ('system', 'ai-service-alert', now())
      ON CONFLICT ("userId", kind) DO UPDATE SET sent_at = now()
        WHERE email_log.sent_at <= now() - interval '6 hours'
      RETURNING 1
    `;
    if (mine.length === 0) return;
    const to = process.env.ALERT_EMAIL || "info@heyvera.live";
    const credits = !daily && /402|credits/i.test(msg);
    const what = daily
      ? "Gemini's daily limit is used up on all voice models."
      : credits
        ? "The Gemini prepaid credits are used up."
        : "Gemini refused the API key or billing.";
    const todo = daily
      ? "It opens again at midnight Pacific time (11:00 in Turkey). Limits and the next tier: https://aistudio.google.com/rate-limit"
      : credits
        ? "Add credits in AI Studio: https://aistudio.google.com/projects"
        : "Check the API key and billing of the project in AI Studio: https://aistudio.google.com/projects";
    await sendEmail({
      to,
      subject: daily
        ? "HeyVera voice limit reached for today"
        : `HeyVera is down: ${credits ? "Gemini credits used up" : "Gemini refused the key"}`,
      text: `${what} New listens cannot be prepared until this is fixed; listeners see "${BUSY_MESSAGE}"\n\n${todo}\n\nGoogle's answer:\n${msg.slice(0, 600)}\n\nNext warning in 6 hours at the earliest.`,
      html: `<p><b>${what}</b> New listens cannot be prepared until this is fixed; listeners see “${BUSY_MESSAGE}”</p><p>${todo.replace(/(https:\S+)/, '<a href="$1">$1</a>')}</p><p style="color:#666">Google's answer:<br><code>${msg.slice(0, 600).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</code></p><p style="color:#666">Next warning in 6 hours at the earliest.</p>`,
    });
  } catch (err) {
    console.error("[ai-alert] could not warn the owner", err);
  }
}
