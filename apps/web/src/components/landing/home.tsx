// The home page in one language: "/" is English, "/de", "/fr"… are the others.
import type { Metadata } from "next";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { billingEnabled } from "@/lib/stripe";
import { LANGS, LOCALE, translator, type Lang } from "@/i18n/core";
import { dictFor } from "@/i18n/server";
import Landing from "./Landing";

export type Search = Promise<Record<string, string | string[] | undefined>>;

export const homePath = (lang: Lang) => (lang === "en" ? "/" : `/${lang}`);

/** hreflang: which address is which language. */
export const homeLanguages = (base = ""): Record<string, string> => ({
  ...Object.fromEntries(LANGS.map(([code]) => [code, `${base}${homePath(code)}`])),
  "x-default": `${base}/`,
});

export function homeMetadata(lang: Lang): Metadata {
  const { t } = translator(lang, dictFor(lang));
  const title = t("HeyVera: listen to your documents");
  const description = t(
    "HeyVera turns your PDFs, slide decks, Word files and web articles into audio. Listen word for word, explained in plain language, or as a five-minute summary, on the commute, the drive or the run."
  );
  const images = [{ url: "/og-heyvera.png", width: 1200, height: 630, alt: `HeyVera: ${t("Documents you can listen to.")}` }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: homePath(lang), languages: homeLanguages() },
    openGraph: {
      type: "website",
      url: `https://heyvera.live${homePath(lang)}`,
      siteName: "HeyVera",
      locale: LOCALE[lang].replace("-", "_"),
      title,
      description,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og-heyvera.png"] },
  };
}

/** Public, for everyone. Signed-in visitors get a link to their library instead of "Sign in". */
export async function Home({ lang, searchParams }: { lang: Lang; searchParams: Search }) {
  let signedIn = false;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    signedIn = !!session?.user;
  } catch {
    signedIn = false;
  }
  return (
    <Landing
      lang={lang}
      signedIn={signedIn}
      accountDeleted={(await searchParams).deleted === "1"}
      paymentsOpen={billingEnabled()}
    />
  );
}
