/**
 * The language a person uses HeyVera in, kept for the emails (email_prefs.lang).
 * Column: migrations/2027-01-02_email_lang.sql. Without it nothing breaks: nothing is
 * remembered and emails go out in English.
 */
import { isLang, LANG_COOKIE, pickLang, type Lang } from "@/i18n/core";
import sql from "@/app/api/utils/sql";

/** iPhone app: its own header. Website: the chosen language. Otherwise the browser or phone. */
export function requestLang(headers: Headers | null | undefined): Lang {
  const app = headers?.get("x-vera-lang");
  if (isLang(app)) return app;
  const cookie = headers?.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=([a-z]{2})(?:;|$)`))?.[1];
  return pickLang(cookie, headers?.get("accept-language") ?? null);
}

/** Never throws: a sign-in or a page must not fail because of this. */
export async function rememberEmailLang(userId: string, lang: Lang): Promise<void> {
  try {
    await sql`
      INSERT INTO email_prefs ("userId", lang) VALUES (${userId}, ${lang})
      ON CONFLICT ("userId") DO UPDATE SET lang = EXCLUDED.lang
      WHERE email_prefs.lang IS DISTINCT FROM EXCLUDED.lang
    `;
  } catch (err) {
    if ((err as { code?: string })?.code !== "42703") console.error("[email-lang]", err);
  }
}

/** The remembered language, English if unknown. */
export async function emailLang(userId: string): Promise<Lang> {
  try {
    const [row] = await sql`SELECT lang FROM email_prefs WHERE "userId" = ${userId}`;
    return isLang(row?.lang) ? row.lang : "en";
  } catch {
    return "en";
  }
}
