// HeyVera — a public use-case page ("guide"), server-rendered for search. Uses the
// home page's header, styles and footer so the pages read as one site.

import type { Metadata } from "next";
import { Logo, LogoMark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { guide, guideLanguages, guidePath, guidesFor, type Guide } from "./guides";
import { APP_STORE_URL } from "./appStore";
import { LOCALE, translator, type Lang, type Translator } from "@/i18n/core";
import { dictFor } from "@/i18n/dict";
import { LangProvider, LangSelect } from "@/i18n/client";
import s from "./landing.module.css";
import g from "./guide.module.css";

const SITE = "https://heyvera.live";
const CONTACT = "info@heyvera.live";
export const SOCIAL = {
  x: "https://x.com/heyveraapp",
  instagram: "https://www.instagram.com/heyveraapp/",
  tiktok: "https://www.tiktok.com/@heyveraapp",
};

export function guideMetadata(slug: string, lang: Lang = "en"): Metadata {
  const x = guide(slug, lang);
  const path = guidePath(lang, x);
  return {
    title: { absolute: `${x.title} | HeyVera` },
    description: x.description,
    alternates: { canonical: path, languages: guideLanguages(x) },
    openGraph: {
      type: "website",
      url: `${SITE}${path}`,
      siteName: "HeyVera",
      locale: LOCALE[lang].replace("-", "_"),
      title: x.title,
      description: x.description,
      images: [{ url: "/og-heyvera.png", width: 1200, height: 630, alt: "HeyVera" }],
    },
    twitter: { card: "summary_large_image", title: x.title, description: x.description, images: ["/og-heyvera.png"] },
  };
}

// The guides are in English, German and Turkish; the privacy policy and the Impressum only in English.
export function SiteFooter({ tr = translator("en", {}) }: { tr?: Translator }) {
  const { t, lang } = tr;
  const guides = guidesFor(lang).filter((x) => !x.unlisted);
  return (
    <footer className={s.footer}>
      {guides.length > 0 && <span className={g.footerGuides}>
        {guides.map((x) => (
          <a key={x.slug} href={guidePath(lang, x)}>
            {x.title.split(":")[0]}
          </a>
        ))}
      </span>}
      <span>HeyVera · heyvera.live</span>
      <span className={s.footerLinks}>
        <a href={APP_STORE_URL}>{t("iPhone app")}</a>
        <a href={SOCIAL.x} target="_blank" rel="me noopener noreferrer">
          X
        </a>
        <a href={SOCIAL.instagram} target="_blank" rel="me noopener noreferrer">
          Instagram
        </a>
        <a href={SOCIAL.tiktok} target="_blank" rel="me noopener noreferrer">
          TikTok
        </a>
        <a href="/privacy">{t("Privacy")}</a>
        <a href="/impressum">Impressum</a>
        <a href={`mailto:${CONTACT}`}>{t("Contact")}</a>
      </span>
    </footer>
  );
}

export default function GuidePage({ slug, lang = "en" }: { slug: string; lang?: Lang }) {
  const x: Guide = guide(slug, lang);
  const tr = translator(lang, dictFor(lang));
  const { t } = tr;
  // The sign-in pages follow the language of this page (LangProvider reads ?lang=).
  const inLang = lang === "en" ? "" : `&lang=${lang}`;
  const signup = `/account/signup?callbackUrl=/library${inLang}`;
  const browserTexts = ["Switch to light mode", "Switch to dark mode"];
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: lang,
    mainEntity: x.faq.map(([q, a]) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };

  return (
    <LangProvider lang={lang} dict={Object.fromEntries(browserTexts.map((key) => [key, t(key)]))} fixed>
    <div className={s.page} lang={lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <header className={s.header}>
        <a href={lang === "en" ? "/" : `/${lang}`} className={s.brand} aria-label={t("HeyVera home")}>
          <Logo size={28} />
        </a>
        <nav className={s.nav} aria-label={t("My account")}>
          <LangSelect lang={lang} label={t("Language")} home className={s.langSelect} />
          <ThemeToggle className={s.iconButton} />
          <a href={`/account/signin?callbackUrl=/library${inLang}`} className={s.navLink}>
            {t("Sign in")}
          </a>
        </nav>
      </header>

      <main>
        <section className={g.hero}>
          <h1 className={s.h1}>{x.h1}</h1>
          <p className={s.lede}>{x.lede}</p>
          <div className={s.ctas}>
            <a href={signup} className={s.primary}>
              {t("Try it free")}
            </a>
            <a href={APP_STORE_URL} className={s.secondary}>
              {t("Get the iPhone app")}
            </a>
          </div>
        </section>

        {x.sections.map((sec) => (
          <section key={sec.h} className={s.section}>
            <h2 className={s.h2}>{sec.h}</h2>
            <div className={g.prose}>
              {sec.p.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}

        <section className={s.section}>
          <h2 className={s.h2}>{t("How it works")}</h2>
          <ol className={s.steps}>
            {x.steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={s.section}>
          <h2 className={s.h2}>{t("Questions")}</h2>
          <div className={s.faq}>
            {x.faq.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={s.closing}>
          <LogoMark size={44} />
          <p className={s.closingText}>{x.closing}</p>
          <a href={signup} className={s.primary}>
            {t("Try it free")}
          </a>
        </section>
      </main>

      <SiteFooter tr={tr} />
    </div>
    </LangProvider>
  );
}
