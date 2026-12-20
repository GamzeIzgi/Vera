// Vera — public home page for visitors who are not signed in (server-rendered for SEO).

import { Logo, LogoMark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import s from "./landing.module.css";
import { SiteFooter, SOCIAL } from "./GuidePage";
import { APP_STORE_URL } from "./appStore";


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

const PLANS = [
  {
    name: "Trial week",
    price: "Free",
    note: "for 7 days after you sign up",
    points: ["3 hours of new audio", "Every mode, including the two-host podcast", "Download the text as a Word file", "Photos and scanned PDFs up to 30 pages"],
  },
  {
    name: "Free",
    price: "€0",
    note: "after the trial week",
    points: ["30 minutes of new audio a month", "Read, Explain and Abstract with one narrator", "Photos and scanned PDFs up to 5 pages"],
  },
  {
    name: "Plus",
    price: "€7.99",
    note: "a month, or €59 a year. Coming soon",
    points: ["8 hours of new audio a month", "Two-host podcast", "Download the text as a Word file", "Photos and scanned PDFs up to 30 pages"],
  },
  {
    name: "Pro",
    price: "€14.99",
    note: "a month, or €119 a year. Coming soon",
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

// A sentence from a report, shown as text, then as word-shaped blocks, then as sound.
const SAMPLE_LINES = [
  "Revenue grew 12 percent in the third quarter,",
  "driven by new contracts in Germany and Poland.",
];
const FADING_WORDS = "Operating costs stayed flat while the team doubled its output and".split(" ");
const WAVE = [6, 11, 17, 9, 22, 14, 27, 19, 12, 24, 30, 18, 10, 21, 26, 15, 8, 19, 23, 13, 7, 16, 25, 20, 11, 28, 17, 9, 14, 22, 12, 6];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "HeyVera",
  alternateName: ["Hey Vera", "Vera", "heyvera"],
  url: "https://heyvera.live",
  downloadUrl: APP_STORE_URL,
  sameAs: [SOCIAL.x, SOCIAL.instagram, SOCIAL.tiktok, APP_STORE_URL],
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Web, iOS",
  description:
    "HeyVera turns PDFs, PowerPoint decks, Word files and web articles into audio: read word for word, explained in plain language, or summarized in a short briefing.",
  inLanguage: ["en", "tr", "de", "fr", "es", "it", "pt", "nl", "pl", "id"],
};

const faqLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map(([q, a]) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
};

export default function Landing({
  signedIn = false,
  accountDeleted = false,
  paymentsOpen = false,
}: {
  signedIn?: boolean;
  accountDeleted?: boolean;
  paymentsOpen?: boolean;
}) {
  return (
    <div className={s.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />

      <header className={s.header}>
        <a href="/" className={s.brand} aria-label="HeyVera home">
          <Logo size={28} />
        </a>
        <nav className={s.nav} aria-label="Account">
          <ThemeToggle className={s.iconButton} />
          {signedIn ? (
            <>
              <a href="/library" className={s.navLink}>
                Library
              </a>
              <a href="/account" className={s.navLink}>
                My account
              </a>
            </>
          ) : (
            <a href="/account/signin?callbackUrl=/library" className={s.navLink}>
              Sign in
            </a>
          )}
        </nav>
      </header>

      <main>
        {accountDeleted && (
          <p className={s.notice} role="status">
            Your account and all of its data have been deleted.
          </p>
        )}
        <section className={s.hero}>
          <div className={s.heroText}>
            <h1 className={s.h1}>Documents you can listen to.</h1>
            <p className={s.lede}>
              HeyVera reads your PDFs, slide decks, Word files and web articles out loud. Word for
              word, explained in plain language, or summed up in five minutes. For the commute,
              the drive and every hour away from a screen.
            </p>
            <div className={s.ctas}>
              {signedIn ? (
                <a href="/library" className={s.primary}>
                  Open your library
                </a>
              ) : (
                <a href="/account/signup?callbackUrl=/library" className={s.primary}>
                  Create an account
                </a>
              )}
              <a href={APP_STORE_URL} className={s.secondary}>
                Get the iPhone app
              </a>
            </div>
            <a href={APP_STORE_URL} className={s.qr}>
              <span className={s.qrCode}>
                <img src="/appstore-qr.svg" alt="QR code for HeyVera on the App Store" width={84} height={84} />
              </span>
              <span className={s.qrText}>
                On a computer? Point your iPhone camera here to get the app.
              </span>
            </a>
          </div>

          <figure className={s.specimen} aria-label="A page of a report turning into audio">
            <div className={s.sheet}>
              <p className={s.sheetLine}>{SAMPLE_LINES.join(" ")}</p>
              <p className={s.blocks} aria-hidden="true">
                {FADING_WORDS.map((w, i) => (
                  <span key={i} style={{ width: `${w.length * 0.52 + 0.4}em` }} />
                ))}
              </p>
              <div className={s.wave} aria-hidden="true">
                {WAVE.map((h, i) => (
                  <span key={i} style={{ height: `${h}px`, animationDelay: `${(i % 8) * 0.11}s` }} />
                ))}
              </div>
            </div>
            <div className={s.player} aria-hidden="true">
              <span className={s.play}>
                <svg width="14" height="14" viewBox="0 0 14 14">
                  <path d="M3 1.8v10.4L12 7z" fill="currentColor" />
                </svg>
              </span>
              <span className={s.playerText}>
                <span className={s.playerTitle}>Quarterly report</span>
                <span className={s.playerMeta}>Explain, part 2 of 5</span>
              </span>
              <span className={s.progress}>
                <span />
              </span>
              <span className={s.time}>3:12</span>
            </div>
          </figure>
        </section>

        <section className={s.section} aria-labelledby="modes">
          <h2 id="modes" className={s.h2}>
            Three ways to listen
          </h2>
          <div className={s.modes}>
            {MODES.map((m) => (
              <div key={m.name} className={s.mode}>
                <h3 className={s.modeName}>{m.name}</h3>
                <p>{m.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={s.section} aria-labelledby="people">
          <h2 id="people" className={s.h2}>
            For time you would otherwise lose
          </h2>
          <dl className={s.people}>
            {PEOPLE.map(([who, what]) => (
              <div key={who} className={s.person}>
                <dt>{who}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={s.section} aria-labelledby="how">
          <h2 id="how" className={s.h2}>
            How it works
          </h2>
          <ol className={s.steps}>
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <p className={s.formats}>
            Reads PDF, including scanned pages, Word, PowerPoint, TXT, Markdown and RTF, photos of
            printed pages, web articles, and shared Google Docs and Slides. Speaks English, Turkish, German, French,
            Spanish, Italian, Portuguese, Dutch, Polish and Indonesian.
          </p>
        </section>

        <section className={s.section} aria-labelledby="plans">
          <h2 id="plans" className={s.h2}>
            Plans
          </h2>
          <div>
            <div className={s.plans}>
              {PLANS.map((p) => (
                <div key={p.name} className={s.plan}>
                  <h3 className={s.planName}>{p.name}</h3>
                  <p className={s.planPrice}>{p.price}</p>
                  <p className={s.planNote}>
                    {paymentsOpen ? p.note.replace(". Coming soon", "") : p.note}
                  </p>
                  <ul>
                    {p.points.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                  {paymentsOpen && (p.name === "Plus" || p.name === "Pro") && (
                    <a
                      href={
                        signedIn
                          ? "/account#plans"
                          : "/account/signup?callbackUrl=/account%23plans"
                      }
                      className={s.planButton}
                    >
                      Choose {p.name}
                    </a>
                  )}
                </div>
              ))}
            </div>
            <p className={s.planFoot}>
              Only new audio counts. Listening again is always free. Prices in euros.

            </p>
          </div>
        </section>

        <section className={s.section} aria-labelledby="faq">
          <h2 id="faq" className={s.h2}>
            Questions
          </h2>
          <div className={s.faq}>
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={s.closing}>
          <LogoMark size={44} />
          <p className={s.closingText}>Your reading list, ready for the road.</p>
          <div className={s.closingCtas}>
            {signedIn ? (
              <a href="/library" className={s.primary}>
                Open your library
              </a>
            ) : (
              <a href="/account/signup?callbackUrl=/library" className={s.primary}>
                Create an account
              </a>
            )}
            <a href={APP_STORE_URL} className={s.secondary}>
              Get the iPhone app
            </a>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
