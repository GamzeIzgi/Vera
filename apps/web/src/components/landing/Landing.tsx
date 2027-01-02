// Vera — public home page for visitors who are not signed in (server-rendered for SEO).

import { Logo, LogoMark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import s from "./landing.module.css";
import { SiteFooter, SOCIAL } from "./GuidePage";
import { APP_STORE_URL } from "./appStore";
import { DemoVideo } from "./DemoVideo";
import { LANGS, translator, type Lang } from "@/i18n/core";
import { LangProvider, LangSelect } from "@/i18n/client";
import { euro } from "@/i18n/money";
import { dictFor } from "@/i18n/server";

// The texts are in English here and translated when the page is made (src/i18n/strings.ts).
// Texts the browser needs as well (buttons that work without loading the page again):
const BROWSER_TEXTS = [
  "Switch to light mode",
  "Switch to dark mode",
  "Play with sound",
  "Stop",
  "A 40-page PDF is opened in HeyVera and read aloud, with its pages on screen",
];


const MODES = [
  {
    name: "Read",
    text: "Every word, in the document’s own language. Or translated into yours before it is read.",
  },
  {
    name: "Explain",
    text: "A walk-through in plain language, part by part, with charts and diagrams described. One narrator or two hosts.",
  },
  {
    name: "Abstract",
    text: "The main message, the key points and the numbers that matter, in a briefing of up to five minutes.",
  },
];

// What people would miss if they never got to the questions: [icon, title, text].
const FEATURES = [
  [
    "M4 6h9M8.5 4v2M11 6c-.8 3.5-3.3 6.2-6.5 7.5M6.5 9c1 2 3 3.7 5 4.5M12.5 20l4-9.5 4 9.5M14 17h5",
    "Foreign document, your language",
    "Add a letter in German or a report in English and hear it in your language. Choose any of 10 languages.",
  ],
  [
    "M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z",
    "Have it explained",
    "HeyVera goes through a difficult text part by part in plain language. Charts are described too.",
  ],
  [
    "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
    "Follow the page on screen",
    "For PDFs and photos, the page moves with the voice. Save PowerPoint and Word files as a PDF first.",
  ],
  [
    "M12 4v10M8 10.5l4 4 4-4M5 19.5h14",
    "Listen offline",
    "Save a listen in the iPhone app and play it on a plane or in the underground.",
  ],
  [
    "M5 5h14M5 10h14M5 15h9M5 20h6",
    "Take the text with you",
    "Download the summary, the explanation or the full text as a Word file, in the language you listened in. In the trial week, Plus and Pro.",
  ],
  [
    "M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5zM12 9a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7",
    "Photograph it, hear it",
    "A photo of a printed page or a letter is enough. Web links work too.",
  ],
];

const PEOPLE = [
  ["Commuters and drivers", "Finish the reading before you reach the office."],
  ["Students", "Go through lecture notes and assigned readings on the way to campus, and again before the exam."],
  ["Managers and professionals", "Walk into the meeting having heard the report, the board deck or the contract."],
  ["Consultants and sales teams", "Brief yourself on a client between two appointments."],
  ["Researchers", "Work through papers while you walk, run or cook."],
  ["Language learners", "Hear a text in the language you are learning, or have it translated."],
  ["Anyone who reads better by ear", "With dyslexia, low vision or tired eyes, listening can be easier than reading a screen."],
];

const STEPS = [
  ["Add a file, a photo or a link", "PDF, Word, PowerPoint, text files, photos of printed pages, web articles and shared Google Docs."],
  ["Choose how to listen", "Read, Explain or Abstract, the language, and only the pages you need."],
  ["Press play", "The first part starts in moments; the rest is prepared while you listen."],
];

const PLANS: { name: string; price?: number; year?: number; note?: string; points: string[] }[] = [
  {
    name: "Trial week",
    note: "For 7 days after you sign up",
    points: ["3 hours of new audio", "Every mode, including the two-host podcast", "Download the text as a Word file", "Photos and scanned PDFs up to 30 pages"],
  },
  {
    name: "Free",
    price: 0,
    note: "After the trial week",
    points: ["30 minutes of new audio a month", "Read, Explain and Abstract with one narrator", "Photos and scanned PDFs up to 5 pages"],
  },
  {
    name: "Plus",
    price: 7.99,
    year: 59,
    points: ["8 hours of new audio a month", "Two-host podcast", "Download the text as a Word file", "Photos and scanned PDFs up to 30 pages"],
  },
  {
    name: "Pro",
    price: 14.99,
    year: 119,
    points: ["25 hours of new audio a month", "Everything in Plus"],
  },
];

const FAQ = [
  [
    "Who can see my documents?",
    "Only you. Documents are processed by our AI provider to write and voice the narration and are never shared. You can delete a document, or your whole account with everything in it, at any time.",
  ],
  [
    "Which languages does HeyVera speak?",
    "English, Turkish, German, French, Spanish, Italian, Portuguese, Dutch, Polish and Indonesian. HeyVera detects the language of the document and can narrate it in any of the others.",
  ],
  [
    "What about charts, images and scanned pages?",
    "Charts, diagrams and photos are described aloud if you want them. Scanned PDFs and photos of printed pages are read too: take a picture of a page and listen to it.",
  ],
  [
    "Is there an iPhone app?",
    "Yes. HeyVera is on the App Store for iPhone, with offline listening and lock-screen controls. Your library is the same on the web and in the app.",
  ],
  [
    "Can I listen offline?",
    "Yes, in the iPhone app. Save a listen for offline listening and play it with no connection, on a plane, in the underground or anywhere without signal. Making new audio needs an internet connection.",
  ],
  [
    "Can I download the text?",
    "Yes, in the trial week and with Plus or Pro. When all parts of a listen are ready, download the summary, the explanation or the full text as one Word file, in the language you listened in.",
  ],
  [
    "Is HeyVera free?",
    "Every account starts with a free trial week with 3 hours of audio. After that you keep 30 free minutes of new audio every month. Listening again to audio you already made is always free.",
  ],
  [
    "How large can a document be?",
    "Up to 25 MB per file.",
  ],
];

// The same pictures as on the App Store.
const SHOTS = [
  ["pdf-to-audio.webp", "Turn your documents into audio"],
  ["three-ways.webp", "Word for word, explained or summed up"],
  ["german-letter.webp", "A letter in another language, explained in yours"],
];

/** The pictures of the app, in the language of the page (also in sitemap.ts). */
export const shotUrls = (lang: Lang) => SHOTS.map(([src]) => (lang === "en" ? `/demo/${src}` : `/demo/${lang}/${src}`));

/** Also the page's description for search engines (home.tsx). */
export const HOME_DESCRIPTION =
  "Listen to PDFs, Word files, slides and photos in your language. Follow the page on screen, have it explained or summed up, download the text, play offline.";

const appLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "HeyVera",
  alternateName: ["Hey Vera", "Vera", "heyvera"],
  url: "https://heyvera.live",
  downloadUrl: APP_STORE_URL,
  sameAs: [SOCIAL.x, SOCIAL.instagram, SOCIAL.tiktok, APP_STORE_URL],
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Web, iOS",
  image: "https://heyvera.live/icon-512.png",
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" }, // the free plan
  inLanguage: LANGS.map(([code]) => code),
};

export default function Landing({
  lang = "en",
  signedIn = false,
  accountDeleted = false,
  paymentsOpen = false,
}: {
  lang?: Lang;
  signedIn?: boolean;
  accountDeleted?: boolean;
  paymentsOpen?: boolean;
}) {
  const dict = dictFor(lang);
  const tr = translator(lang, dict);
  const { t } = tr;
  // The sign-in pages follow the language of this page (LangProvider reads ?lang=).
  const inLang = lang === "en" ? "" : `&lang=${lang}`;
  const jsonLd = {
    ...appLd,
    description: t(HOME_DESCRIPTION),
    url: `https://heyvera.live${lang === "en" ? "/" : `/${lang}`}`,
    featureList: FEATURES.map(([, title, text]) => `${t(title)}: ${t(text)}`),
    screenshot: shotUrls(lang).map((path) => `https://heyvera.live${path}`),
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: lang,
    mainEntity: FAQ.map(([q, a]) => ({
      "@type": "Question",
      name: t(q),
      acceptedAnswer: { "@type": "Answer", text: t(a) },
    })),
  };
  const [onTheWay, onTheWayMark, onTheWayEnd] = t("Your documents, read to you *on the way.*").split("*");
  return (
    <LangProvider lang={lang} dict={Object.fromEntries(BROWSER_TEXTS.map((key) => [key, t(key)]))} fixed>
    <div className={s.page} lang={lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />

      <header className={s.header}>
        <a href={lang === "en" ? "/" : `/${lang}`} className={s.brand} aria-label={t("HeyVera home")}>
          <Logo size={28} />
        </a>
        <nav className={s.nav} aria-label={t("My account")}>
          <LangSelect lang={lang} label={t("Language")} home className={s.langSelect} />
          <ThemeToggle className={s.iconButton} />
          {signedIn ? (
            <>
              <a href="/library" className={s.navLink}>
                {t("Library")}
              </a>
              <a href="/account" className={s.navLink}>
                {t("My account")}
              </a>
            </>
          ) : (
            <a href={`/account/signin?callbackUrl=/library${inLang}`} className={s.navLink}>
              {t("Sign in")}
            </a>
          )}
        </nav>
      </header>

      <main>
        {accountDeleted && (
          <p className={s.notice} role="status">
            {t("Your account and all of its data have been deleted.")}
          </p>
        )}
        <section className={s.hero}>
          <div className={s.heroText}>
            <h1 className={s.h1}>{t("Documents you can listen to.")}</h1>
            <p className={s.lede}>
              {t("HeyVera reads your PDFs, slide decks, Word files and web articles out loud. Word for word, explained in plain language, or summed up in five minutes. On the commute, in the car, on a plane.")}
            </p>
            <div className={s.ctas}>
              {signedIn ? (
                <a href="/library" className={s.primary}>
                  {t("Open your library")}
                </a>
              ) : (
                <a href={`/account/signup?callbackUrl=/library${inLang}`} className={s.primary}>
                  {t("Create an account")}
                </a>
              )}
              <a href={APP_STORE_URL} className={s.secondary}>
                {t("Get the iPhone app")}
              </a>
            </div>
            <a href={APP_STORE_URL} className={s.qr}>
              <span className={s.qrCode}>
                <img src="/appstore-qr.svg" alt={t("QR code for HeyVera on the App Store")} width={84} height={84} />
              </span>
              <span className={s.qrText}>
                {t("On a computer? Point your iPhone camera here to get the app.")}
              </span>
            </a>
          </div>

          <DemoVideo />
        </section>

        <section className={s.section} aria-labelledby="features">
          <h2 id="features" className={s.h2}>
            {t("What HeyVera does for you")}
          </h2>
          <div>
            <ul className={s.features}>
              {FEATURES.map(([icon, title, text]) => (
                <li key={title}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={icon} />
                  </svg>
                  <h3>{t(title)}</h3>
                  <p>{t(text)}</p>
                </li>
              ))}
            </ul>
            <div className={s.shots}>
              {SHOTS.map(([src, alt]) => (
                <img key={src} src={lang === "en" ? `/demo/${src}` : `/demo/${lang}/${src}`} alt={t(alt)} width={640} height={1385} loading="lazy" />
              ))}
            </div>
          </div>
        </section>

        <section className={s.section} aria-labelledby="modes">
          <h2 id="modes" className={s.h2}>
            {t("Three ways to listen")}
          </h2>
          <div className={s.modes}>
            {MODES.map((m) => (
              <div key={m.name} className={s.mode}>
                <h3 className={s.modeName}>{t(m.name)}</h3>
                <p>{t(m.text)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={s.photo} aria-labelledby="on-the-way">
          <div className={s.photoFrame}>
            <img
              src="/demo/on-the-way.webp"
              alt={t("A woman listens to a document with earbuds on a plane")}
              width={2000}
              height={1125}
              loading="lazy"
            />
            <div className={s.photoText}>
              <h2 id="on-the-way">
                {onTheWay}
                <em>{onTheWayMark}</em>
                {onTheWayEnd}
              </h2>
              <p>{t("On the train, in the car or on a plane. The iPhone app plays saved listens offline.")}</p>
            </div>
          </div>
        </section>

        <section className={s.section} aria-labelledby="people">
          <h2 id="people" className={s.h2}>
            {t("For time you would otherwise lose")}
          </h2>
          <dl className={s.people}>
            {PEOPLE.map(([who, what]) => (
              <div key={who} className={s.person}>
                <dt>{t(who)}</dt>
                <dd>{t(what)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={s.section} aria-labelledby="how">
          <h2 id="how" className={s.h2}>
            {t("How it works")}
          </h2>
          <ol className={s.steps}>
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <h3>{t(title)}</h3>
                <p>{t(text)}</p>
              </li>
            ))}
          </ol>
          <p className={s.formats}>
            {t("Reads PDF, including scanned pages, Word, PowerPoint, TXT, Markdown and RTF, photos of printed pages, web articles, and shared Google Docs and Slides. Speaks English, Turkish, German, French, Spanish, Italian, Portuguese, Dutch, Polish and Indonesian.")}
          </p>
        </section>

        <section className={s.section} aria-labelledby="plans">
          <h2 id="plans" className={s.h2}>
            {t("Plans")}
          </h2>
          <div>
            <div className={s.plans}>
              {PLANS.map((p) => (
                <div key={p.name} className={s.plan}>
                  <h3 className={s.planName}>{t(p.name)}</h3>
                  <p className={s.planPrice}>{p.price === undefined ? t("Free") : euro(p.price, lang)}</p>
                  <p className={s.planNote}>
                    {p.note ? t(p.note) : t("a month, or {price} a year", { price: euro(p.year ?? 0, lang) })}
                    {!p.note && !paymentsOpen ? `. ${t("Coming soon")}` : ""}
                  </p>
                  <ul>
                    {p.points.map((pt) => (
                      <li key={pt}>{t(pt)}</li>
                    ))}
                  </ul>
                  {paymentsOpen && (p.name === "Plus" || p.name === "Pro") && (
                    <a
                      href={
                        signedIn
                          ? "/account#plans"
                          : `/account/signup?callbackUrl=/account%23plans${inLang}`
                      }
                      className={s.planButton}
                    >
                      {t("Choose {plan}", { plan: p.name })}
                    </a>
                  )}
                </div>
              ))}
            </div>
            <p className={s.planFoot}>
              {t("Only new audio counts. Listening again is always free. Prices in euros.")}
             </p>
          </div>
        </section>

        <section className={s.section} aria-labelledby="faq">
          <h2 id="faq" className={s.h2}>
            {t("Questions")}
          </h2>
          <div className={s.faq}>
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{t(q)}</summary>
                <p>{t(a)}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={s.closing}>
          <LogoMark size={44} />
          <p className={s.closingText}>{t("Your reading list, ready for the road.")}</p>
          <div className={s.closingCtas}>
            {signedIn ? (
              <a href="/library" className={s.primary}>
                {t("Open your library")}
              </a>
            ) : (
              <a href={`/account/signup?callbackUrl=/library${inLang}`} className={s.primary}>
                {t("Create an account")}
              </a>
            )}
            <a href={APP_STORE_URL} className={s.secondary}>
              {t("Get the iPhone app")}
            </a>
          </div>
        </section>
      </main>

      <SiteFooter tr={tr} />
    </div>
    </LangProvider>
  );
}
