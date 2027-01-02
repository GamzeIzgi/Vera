// HeyVera — a public use-case page ("guide"), server-rendered for search. Uses the
// home page's header, styles and footer so the pages read as one site.

import type { Metadata } from "next";
import { Logo, LogoMark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { GUIDES, guide, type Guide } from "./guides";
import { APP_STORE_URL } from "./appStore";
import { translator, type Translator } from "@/i18n/core";
import s from "./landing.module.css";
import g from "./guide.module.css";

const SITE = "https://heyvera.live";
const CONTACT = "info@heyvera.live";
const SIGNUP = "/account/signup?callbackUrl=/library";
export const SOCIAL = {
  x: "https://x.com/heyveraapp",
  instagram: "https://www.instagram.com/heyveraapp/",
  tiktok: "https://www.tiktok.com/@heyveraapp",
};

export function guideMetadata(slug: string): Metadata {
  const x = guide(slug);
  return {
    title: { absolute: `${x.title} | HeyVera` },
    description: x.description,
    alternates: { canonical: `/${x.slug}` },
    openGraph: {
      type: "website",
      url: `${SITE}/${x.slug}`,
      siteName: "HeyVera",
      title: x.title,
      description: x.description,
      images: [{ url: "/og-heyvera.png", width: 1200, height: 630, alt: "HeyVera" }],
    },
    twitter: { card: "summary_large_image", title: x.title, description: x.description, images: ["/og-heyvera.png"] },
  };
}

// The guides, the privacy policy and the Impressum are not translated.
export function SiteFooter({ tr = translator("en", {}) }: { tr?: Translator }) {
  const { t, lang } = tr;
  return (
    <footer className={s.footer}>
      {lang === "en" && <span className={g.footerGuides}>
        {GUIDES.filter((x) => !x.unlisted).map((x) => (
          <a key={x.slug} href={`/${x.slug}`}>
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

export default function GuidePage({ slug }: { slug: string }) {
  const x: Guide = guide(slug);
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: x.faq.map(([q, a]) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };

  return (
    <div className={s.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <header className={s.header}>
        <a href="/" className={s.brand} aria-label="HeyVera home">
          <Logo size={28} />
        </a>
        <nav className={s.nav} aria-label="Account">
          <ThemeToggle className={s.iconButton} />
          <a href="/account/signin?callbackUrl=/library" className={s.navLink}>
            Sign in
          </a>
        </nav>
      </header>

      <main>
        <section className={g.hero}>
          <h1 className={s.h1}>{x.h1}</h1>
          <p className={s.lede}>{x.lede}</p>
          <div className={s.ctas}>
            <a href={SIGNUP} className={s.primary}>
              Try it free
            </a>
            <a href={APP_STORE_URL} className={s.secondary}>
              Get the iPhone app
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
          <h2 className={s.h2}>How it works</h2>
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
          <h2 className={s.h2}>Questions</h2>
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
          <a href={SIGNUP} className={s.primary}>
            Try it free
          </a>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
