// HeyVera — content of the public use-case pages ("guides"). One entry per page; the
// route folders under src/app/<slug>/page.tsx render them with <GuidePage>.
// English first; keep every claim true to what the product does today.

export type Guide = {
  slug: string;
  /** <title> and the main heading */
  title: string;
  h1: string;
  description: string;
  lede: string;
  /** short sections: heading + paragraphs */
  sections: { h: string; p: string[] }[];
  steps: [string, string][];
  /** optional comparison table: first row is the header */
  table?: { caption: string; rows: string[][]; note: string };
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
    slug: "speechify-alternative",
    title: "HeyVera vs Speechify: a Speechify alternative",
    h1: "Looking for a Speechify alternative?",
    description:
      "How HeyVera compares with Speechify: reading word for word versus explaining and summarizing documents, languages, and price.",
    lede:
      "Speechify is built to read text aloud, word for word and fast. HeyVera is built to help you understand a document by ear: it can read it, explain it in plain language, or sum it up.",
    sections: [
      {
        h: "When Speechify is the better fit",
        p: [
          "If you want to speed-listen to books and long texts word for word, in a wide choice of voices, Speechify is made for that.",
        ],
      },
      {
        h: "When HeyVera is the better fit",
        p: [
          "If your documents are reports, slides, papers or lecture notes, hearing every line is often not what you need. HeyVera explains them in plain language, describes charts and diagrams, and can give you a five-minute summary instead.",
          "HeyVera can also translate a document into one of 10 languages before reading it, which helps if you work or study in a second language.",
        ],
      },
    ],
    steps: [
      ["Add a document", "PDF, Word, PowerPoint, a photo or a link."],
      ["Choose Read, Explain or Abstract", "Word for word, explained, or summarized."],
      ["Try it free", "A trial week with 3 hours of audio, then 30 free minutes a month."],
    ],
    table: {
      caption: "HeyVera and Speechify Premium at a glance",
      rows: [
        ["", "HeyVera", "Speechify Premium"],
        ["Built for", "Understanding documents by ear", "Reading text aloud, fast"],
        ["Ways to listen", "Read, Explain (one narrator or two hosts), Abstract", "See speechify.com"],
        ["Price", "Plus €7.99 a month or €59 a year", "$29 a month or $139 a year"],
      ],
      note:
        "Speechify prices as published by Speechify, checked December 2026. Plans and features change; see speechify.com for theirs.",
    },
    faq: [
      [
        "Can HeyVera read word for word like Speechify?",
        "Yes. Read mode narrates every word, in the document's own language or translated into yours.",
      ],
      [
        "Is there a free plan?",
        "Yes. A trial week with 3 hours of new audio, then 30 free minutes a month. Listening again is always free.",
      ],
    ],
    closing: "Try the reader that explains.",
  },
];

export function guide(slug: string): Guide {
  const g = GUIDES.find((x) => x.slug === slug);
  if (!g) throw new Error(`Unknown guide: ${slug}`);
  return g;
}
