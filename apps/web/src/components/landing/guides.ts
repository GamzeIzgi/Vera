// HeyVera — content of the public use-case pages ("guides"). One entry per page; the
// route folders under src/app/<slug>/page.tsx render them with <GuidePage>.
// English first; keep every claim true to what the product does today. German and Turkish:
// guides-de.ts and guides-tr.ts, shown at /de/<slug> and /tr/<slug> by app/[lang]/[guide].
import { LANGS, type Lang } from "@/i18n/core";
import { GUIDES_DE } from "./guides-de";
import { GUIDES_TR } from "./guides-tr";

export type Guide = {
  slug: string;
  /** translations: the slug of the same page in English */
  en?: string;
  /** true = not linked from the site (footer); still in the sitemap for search */
  unlisted?: boolean;
  /** <title> and the main heading */
  title: string;
  h1: string;
  description: string;
  lede: string;
  /** short sections: heading + paragraphs */
  sections: { h: string; p: string[] }[];
  steps: [string, string][];
  faq: [string, string][];
  closing: string;
};

export const GUIDES: Guide[] = [
  {
    slug: "pdf-to-audio",
    title: "PDF to audio: listen to any PDF",
    h1: "Turn any PDF into audio.",
    description:
      "Upload a PDF and listen to it: read word for word, explained in plain language, or summed up in five minutes. Scanned pages, charts and 10 languages included.",
    lede:
      "Upload a PDF and press play. HeyVera reads it word for word, explains it in plain language, or sums it up in a short briefing. Pick only the pages you need.",
    sections: [
      {
        h: "More than a voice reading lines",
        p: [
          "Most PDF readers turn text into speech line by line, including page numbers, footnotes and table fragments. HeyVera first works out the structure of the document, then narrates it in parts you can skip between.",
          "Charts, diagrams and photos can be described aloud, so a report full of figures still makes sense when you only hear it.",
        ],
      },
      {
        h: "Only the pages you need",
        p: [
          "Choose a page range before you start, such as pages 12 to 18 of an 80-page report. HeyVera narrates those pages and nothing else.",
        ],
      },
      {
        h: "Scanned PDFs work too",
        p: [
          "Scanned contracts, old handouts and photographed pages are read with text recognition, so they don't need a text layer.",
        ],
      },
    ],
    steps: [
      ["Upload the PDF", "Files up to 25 MB, including scanned PDFs."],
      ["Choose how to listen", "Read, Explain or Abstract, the language, and the pages."],
      ["Press play", "The first part starts in moments; the rest is prepared while you listen."],
    ],
    faq: [
      [
        "Is it free to convert a PDF to audio?",
        "Every account starts with a free trial week with 3 hours of new audio. After that you keep 30 free minutes of new audio a month. Listening again to audio you already made is always free.",
      ],
      [
        "Can it read a PDF in another language?",
        "Yes. HeyVera speaks English, Turkish, German, French, Spanish, Italian, Portuguese, Dutch, Polish and Indonesian, and can translate a document into any of them before reading it.",
      ],
      [
        "Who can see my PDF?",
        "Only you. Documents are processed by our AI provider to write and voice the narration and are never shared. You can delete a document, or your whole account, at any time.",
      ],
    ],
    closing: "Your next PDF, ready for the road.",
  },
  {
    slug: "listen-to-lecture-notes",
    title: "Listen to lecture notes and readings",
    h1: "Study by listening.",
    description:
      "Turn lecture notes, slides and assigned readings into audio. Hear them explained in plain language on the way to campus and again before the exam.",
    lede:
      "Add your lecture slides, notes or the week's assigned reading. HeyVera explains them in plain language, part by part, so you can study on the bus, at the gym or on a walk.",
    sections: [
      {
        h: "Slides explained, not just read",
        p: [
          "Lecture slides are mostly bullet points. Read aloud as they are, they make little sense. In Explain mode, HeyVera connects the points into a walk-through and describes the charts and diagrams on each slide.",
        ],
      },
      {
        h: "A five-minute recap before the exam",
        p: [
          "Abstract mode gives you the main message, the key points and the numbers that matter in a briefing of up to five minutes. Make one per lecture and play them back to back before the exam.",
        ],
      },
      {
        h: "Two hosts, if you learn better from a conversation",
        p: [
          "Explain mode can also be a conversation between two hosts who talk the material through, like a podcast about your own course.",
        ],
      },
      {
        h: "Studying in a second language",
        p: [
          "International students can hear a reading in the language of the course, or translated into their own first. HeyVera speaks 10 languages.",
        ],
      },
    ],
    steps: [
      ["Add slides or notes", "PDF, PowerPoint, Word, a photo of a handout, or a shared Google Doc."],
      ["Choose Explain or Abstract", "A walk-through, or a five-minute recap."],
      ["Listen anywhere", "Skip between parts and listen again for free."],
    ],
    faq: [
      [
        "Can it read PowerPoint slides?",
        "Yes. PowerPoint files and shared Google Slides are supported, and so are PDF exports of slides.",
      ],
      [
        "Can I photograph a printed handout?",
        "Yes. Take a photo of a printed page and HeyVera reads the text on it.",
      ],
      [
        "How much does it cost for students?",
        "You can start free: a trial week with 3 hours of audio, then 30 free minutes every month. Plus is €7.99 a month for 8 hours.",
      ],
    ],
    closing: "Your reading list, ready before the lecture.",
  },
  {
    slug: "report-summary-audio",
    title: "Audio summaries of reports and decks",
    h1: "Hear the report before the meeting.",
    description:
      "Turn a long report, board deck or contract into a five-minute audio briefing, or a plain-language walk-through you can listen to between meetings.",
    lede:
      "A 40-page report, a board deck or a contract: HeyVera turns it into a five-minute audio briefing with the main message and the numbers that matter. Listen on the way to the meeting.",
    sections: [
      {
        h: "The briefing, in five minutes",
        p: [
          "Abstract mode gives the main message, the key points and the figures that matter, in a briefing of up to five minutes.",
        ],
      },
      {
        h: "The details, when you need them",
        p: [
          "Explain mode walks through the document part by part in plain language, with charts and tables described. Jump straight to the section you care about.",
        ],
      },
      {
        h: "Just the pages that matter",
        p: [
          "Pick a page range, such as the executive summary and the financials, and hear only those.",
        ],
      },
    ],
    steps: [
      ["Add the document", "PDF, Word, PowerPoint or a link to a web article or shared Google Doc."],
      ["Choose Abstract or Explain", "A short briefing or a full walk-through."],
      ["Listen between meetings", "In the car, on the train or on a walk."],
    ],
    faq: [
      [
        "Is my document kept private?",
        "Yes. Only you can see your documents. They are processed by our AI provider to write and voice the narration and are never shared. Delete them at any time.",
      ],
      [
        "How long can a document be?",
        "Up to 25 MB per file. For long documents, choose the pages you need.",
      ],
      [
        "Can it summarize in another language?",
        "Yes. A German report can be summarized in English, for example. HeyVera speaks 10 languages.",
      ],
    ],
    closing: "Walk into the meeting already briefed.",
  },
  {
    slug: "read-printed-page-aloud",
    title: "Read a printed page aloud from a photo",
    h1: "Take a photo. Hear the page.",
    description:
      "Photograph a printed page, a letter or a handout and listen to it read aloud, explained or translated into one of 10 languages.",
    lede:
      "Photograph a printed page, a letter or a handout. HeyVera reads the text on it aloud, explains it in plain language, or translates it before reading.",
    sections: [
      {
        h: "Letters and forms in a language you don't read well",
        p: [
          "An official letter in German, a school notice in French: photograph it and hear it explained in plain language, in your own language.",
        ],
      },
      {
        h: "Books and handouts",
        p: [
          "Photograph a few pages of a book or a printed handout and listen while you do something else.",
        ],
      },
      {
        h: "For tired eyes",
        p: [
          "If you have dyslexia, low vision or simply tired eyes, listening can be easier than reading small print.",
        ],
      },
    ],
    steps: [
      ["Take or choose a photo", "One page or several."],
      ["Choose how to listen", "Read, Explain or Abstract, in the language you want."],
      ["Press play", "The text is recognized and narrated."],
    ],
    faq: [
      [
        "How many pages can I photograph?",
        "Up to 5 pages on the free plan, and up to 30 during the trial week and on Plus or Pro.",
      ],
      [
        "Does handwriting work?",
        "HeyVera is made for printed text. Clear handwriting is often recognized, but not reliably.",
      ],
      [
        "Which languages are supported?",
        "English, Turkish, German, French, Spanish, Italian, Portuguese, Dutch, Polish and Indonesian.",
      ],
    ],
    closing: "Point, shoot, listen.",
  },
  {
    slug: "alternatives",
    unlisted: true,
    title: "An alternative to Speechify, ElevenReader and NotebookLM",
    h1: "Looking for a different way to listen to documents?",
    description:
      "Comparing Speechify, ElevenReader, NotebookLM and other read-aloud apps? HeyVera reads your PDFs, slides and Word files aloud, explains them in plain language, or sums them up in five minutes.",
    lede:
      "If you are comparing read-aloud and audio apps such as Speechify, ElevenReader, NaturalReader or NotebookLM, here is what HeyVera does, so you can decide whether it fits the way you read.",
    sections: [
      {
        h: "Made for documents",
        p: [
          "HeyVera is built for the documents you work and study with: reports, slide decks, papers, contracts and lecture notes. It works out the structure first and narrates in parts you can skip between.",
        ],
      },
      {
        h: "Three ways to listen",
        p: [
          "Read narrates every word. Explain walks through the document in plain language, with charts and diagrams described, with one narrator or two hosts. Abstract gives the main message and the numbers that matter in up to five minutes.",
        ],
      },
      {
        h: "Only the pages you need, in 10 languages",
        p: [
          "Choose a page range before you start. Hear a document in its own language or translated into English, Turkish, German, French, Spanish, Italian, Portuguese, Dutch, Polish or Indonesian.",
        ],
      },
      {
        h: "Simple pricing",
        p: [
          "Start with a free trial week with 3 hours of audio, then keep 30 free minutes a month. Plus is €7.99 a month for 8 hours; Pro is €14.99 a month for 25 hours. Listening again is always free.",
        ],
      },
    ],
    steps: [
      ["Add a document", "PDF, Word, PowerPoint, a photo of a page, or a link."],
      ["Choose Read, Explain or Abstract", "Word for word, explained, or summarized."],
      ["Press play", "The first part starts in moments."],
    ],
    faq: [
      [
        "Can HeyVera read word for word?",
        "Yes. Read mode narrates every word, in the document's own language or translated into yours.",
      ],
      [
        "Can I bring my documents from another app?",
        "Add the same files to HeyVera: PDF, Word, PowerPoint, text files, photos of pages, web articles and shared Google Docs.",
      ],
      [
        "Is there a free plan?",
        "Yes. A trial week with 3 hours of new audio, then 30 free minutes a month.",
      ],
    ],
    closing: "Try the reader that explains.",
  },
];

/** The guides in a language; the other languages have none yet. */
export const guidesFor = (lang: Lang): Guide[] =>
  lang === "en" ? GUIDES : lang === "de" ? GUIDES_DE : lang === "tr" ? GUIDES_TR : [];

export const guidePath = (lang: Lang, g: Guide) => (lang === "en" ? `/${g.slug}` : `/${lang}/${g.slug}`);

export const findGuide = (lang: Lang, slug: string) => guidesFor(lang).find((x) => x.slug === slug);

export function guide(slug: string, lang: Lang = "en"): Guide {
  const g = findGuide(lang, slug);
  if (!g) throw new Error(`Unknown guide: ${lang}/${slug}`);
  return g;
}

/** hreflang: the same page in the languages that have it. Empty when it is only in English. */
export function guideLanguages(g: Guide, base = ""): Record<string, string> | undefined {
  const en = g.en ?? g.slug;
  const found = LANGS.flatMap(([code]) => {
    const x = guidesFor(code).find((y) => (y.en ?? y.slug) === en);
    return x ? [[code, `${base}${guidePath(code, x)}`] as const] : [];
  });
  return found.length > 1 ? { ...Object.fromEntries(found), "x-default": `${base}/${en}` } : undefined;
}
