// Page view: which page of the document is being heard, for the player.
//
// New listens: when the audio of a Read/Explain part is made, the start of each of its pages
// is found in the sound (heardPages) and saved; the rest of this is for older ones.
// Read: the spoken text IS the page's text, so each page's first words are looked up in it.
// Explain and translated Read: the pages of each part are saved when the listen is created
// (narration_segments.pages), with their share of the part's text. (They can't be worked out
// later: picture descriptions are added to the text and the same cut gives other parts.)
// Summary (Abstract): has no pages of its own; each sentence is matched to the page that
// shares its rarest words and numbers. When nothing fits, no page is shown: better none
// than a wrong one.
import { renderImages } from "./images";
import { filterSectionsByPages, stripPageMarkers } from "./pages";
import { forListening } from "./references";
import { turnAt, type Heard } from "./heard";

export interface PageSpan {
  page: number;
  image: string; // the page's picture, "" when there is none
  from: number; // where it starts in the part, 0–1
  fill: number; // about how far down the page its text goes, 0–1 (the view follows it)
}

type Span = { page: number; from: number };
type Section = { title: string; content: string };

/** Text and picture of every page, in document order. */
export function documentPages(
  sections: Section[]
): Map<number, { text: string; image: string | null; end?: number }> {
  const pages = new Map<number, { text: string; image: string | null; end?: number }>();
  let page = 0;
  for (const sec of sections) {
    for (const line of (sec.content || "").split("\n")) {
      const m = line.trim().match(/^\[\[P:(\d+)\]\]$/);
      if (m) page = Number(m[1]);
      if (page === 0) continue;
      const entry = pages.get(page) ?? { text: "", image: null };
      if (!m) {
        const found = entry.image ? null : line.match(/\[\[IMG:(https?:[^\]|#]+)(?:#end=(\d+))?/);
        if (found) {
          entry.image = found[1];
          if (found[2]) entry.end = Number(found[2]) / 100;
        }
        entry.text += `${line}\n`;
      }
      pages.set(page, entry);
    }
  }
  for (const p of pages.values()) p.text = renderImages(p.text, "strip");
  return pages;
}

// Only for documents from before the end of the text was measured (pageEnd in images.ts).
// A full A4 page has about 42 lines below its top margin; a photo shows some table around it.
function fillOf(text: string, fileType: string): number {
  const lines = text.split("\n").filter((l) => l.trim()).length;
  return Math.min(1, Math.round(((fileType === "pdf" ? 0.12 : 0.17) + lines * 0.022) * 100) / 100);
}

/** Pages of one new Read/Explain part with the share of the part before each of them. */
export function spansOf(draft: string, speakImages: boolean): Span[] {
  const blocks: { page: number; size: number }[] = [];
  for (const piece of draft.split(/(?=^\[\[P:\d+\]\]\s*$)/m)) {
    const page = Number(piece.match(/^\[\[P:(\d+)\]\]/)?.[1] ?? 0);
    const size = renderImages(stripPageMarkers(piece), speakImages ? "speak" : "strip", "en").length;
    if (page > 0 && size > 0) blocks.push({ page, size });
  }
  const total = blocks.reduce((n, b) => n + b.size, 0);
  let before = 0;
  const out: Span[] = [];
  for (const b of blocks) {
    if (out.at(-1)?.page !== b.page) out.push({ page: b.page, from: before / total });
    before += b.size;
  }
  return out;
}

// Letters and digits only, with where each one sits in the text on a time-like scale:
// a new line is a short silence in the audio, worth about this many letters.
const LINE_PAUSE = 9;
function condensed(text: string): { letters: string; at: number[]; total: number } {
  let letters = "";
  const at: number[] = [];
  let pos = 0;
  for (const ch of text) {
    if (/[\p{L}\p{N}]/u.test(ch)) {
      for (const low of ch.toLowerCase()) {
        letters += low;
        at.push(...Array.from({ length: low.length }, () => pos));
      }
    }
    pos += ch === "\n" ? LINE_PAUSE : 1;
  }
  return { letters, at, total: Math.max(1, pos) };
}

// A page can begin in the last words of a part and go on in the next one.
function findStart(letters: string, key: string, cursor: number): number {
  const found = letters.indexOf(key, cursor);
  if (found >= 0) return found;
  for (let n = key.length - 1; n >= Math.min(12, key.length - 1); n--) {
    const tail = letters.length - n;
    if (tail >= cursor && letters.endsWith(key.slice(0, n))) return tail;
  }
  return -1;
}

/** Read: finds the start of each page in the spoken parts. */
export function alignRead(scripts: (string | null)[], pages: Map<number, string>): Span[][] {
  const starts = [...pages]
    .map(([page, text]) => ({ page, key: condensed(text).letters.slice(0, 40) }))
    .filter((p) => p.key.length >= 4);
  let next = 0; // the first page not found yet
  let current = 0;
  return scripts.map((script) => {
    if (!script) return [];
    const { letters, at, total } = condensed(script);
    const out: Span[] = [];
    let cursor = 0;
    for (let i = next; i < starts.length; i++) {
      const found = findStart(letters, starts[i].key, cursor);
      if (found < 0) continue;
      // Words before the first page found belong to the page of the part before.
      if (out.length === 0 && found > 0 && current) out.push({ page: current, from: 0 });
      current = starts[i].page;
      out.push({ page: current, from: found === 0 ? 0 : at[found] / total });
      cursor = found + starts[i].key.length;
      next = i + 1;
    }
    if (out.length === 0 && current) out.push({ page: current, from: 0 });
    return out;
  });
}

const wordsOf = (text: string) =>
  new Set(
    (text.toLowerCase().match(/\d+(?:[.,]\d+)*|\p{L}{4,}/gu) ?? []).map((w) =>
      /^\d/.test(w) ? w : w.slice(0, 7) // "decisions" ~ "decision"
    )
  );
// A sentence must share at least this much (sum of word rarities) with a page.
const MIN_MATCH = 3;

/** Summary: the best page for each sentence; 0 = no clear page. */
export function matchSummary(script: string, pages: Map<number, string>): Span[] {
  const index = [...pages].map(([page, text]) => ({ page, words: wordsOf(text) }));
  const seenOn = new Map<string, number>();
  for (const p of index) for (const w of p.words) seenOn.set(w, (seenOn.get(w) ?? 0) + 1);
  const out: Span[] = [];
  let at = 0;
  for (const sentence of script.match(/[^.!?\n]+(?:[.!?]+(?=\s|$)|\n|$)|[.!?\n]+/g) ?? []) {
    let best = 0;
    let bestScore = 0;
    const words = [...wordsOf(sentence)];
    for (const p of index) {
      let score = 0;
      for (const w of words)
        if (p.words.has(w)) score += Math.log((index.length + 1) / seenOn.get(w)!);
      if (score > bestScore) {
        best = p.page;
        bestScore = score;
      }
    }
    // No clear page: stay on the one shown.
    if (bestScore >= MIN_MATCH && out.at(-1)?.page !== best)
      out.push({ page: best, from: at / Math.max(1, script.length) });
    at += sentence.length;
  }
  return out;
}

/**
 * The pages of a part by the sound itself, to be saved as narration_segments.pages:
 * {"heard":[[1,0],[2,0.19]]}. `starts`: [page, character of the script where it begins].
 */
export function heardPages(starts: [number, number][], heard: Heard, duration: number): string | null {
  if (!starts.length || heard.length < 2 || duration <= 0) return null;
  return JSON.stringify({
    heard: starts.map(([page, at]) => [page, Math.round(turnAt(heard, at, duration) * 10000) / 10000]),
  });
}

/** Where each page begins in the text made from a part's source by `speak`. */
export function pageStarts(source: string, speak: (text: string) => string): [number, number][] {
  const script = speak(source);
  const out: [number, number][] = [];
  for (const m of source.matchAll(/^\[\[P:(\d+)\]\][ \t]*$/gm)) {
    const page = Number(m[1]);
    if (out.at(-1)?.[0] === page) continue;
    // The text before the page, and the space after it. A page that goes on in the middle of
    // a sentence starts a little inside the line.
    let at = Math.min(speak(source.slice(0, m.index)).length, script.length);
    while (at > 0 && /\s/.test(script[at] ?? "")) at++;
    if (at >= script.length) continue; // nothing of it is read
    // A page with nothing to read: the next one starts at the same place and takes over.
    if (out.length && out.at(-1)![1] === at) out.pop();
    out.push([page, at]);
  }
  return out;
}

/** The same from the saved shares, for scripts written by the AI (Explain, translations). */
export function startsFromShares(value: string | null | undefined, length: number): [number, number][] {
  if (isHeard(value)) return []; // already found in an earlier recording: times, not text
  return (savedSpans(value) ?? []).map((s) => [s.page, Math.round(s.from * length)]);
}

/** Saved pages of a part ("[[2,0],[3,0.41]]"), or null. */
const isHeard = (value: string | null | undefined) => !!value?.startsWith('{"heard":');
function savedSpans(value: string | null | undefined): Span[] | null {
  try {
    const saved = JSON.parse(value ?? "null") as [number, number][] | { heard: [number, number][] } | null;
    const list = saved && "heard" in saved ? saved.heard : saved;
    return Array.isArray(list) ? list.map(([page, from]) => ({ page, from })) : null;
  } catch {
    return null;
  }
}

export function listenPages(input: {
  sections: Section[];
  fileType: string;
  mode: "read" | "explain" | "abstract";
  pageList: number[] | null;
  segments: { idx: number; script: string | null; pages?: string | null }[];
}): { idx: number; pages: PageSpan[] }[] {
  const { sections, fileType, mode, pageList, segments } = input;
  // Only these have a picture of the whole page.
  if (fileType !== "pdf" && fileType !== "images") return [];
  const pages = documentPages(sections);
  const spoken = (s: { script: string | null }) =>
    s.script ? s.script.replace("[[VERA_SCRIPT]]\n", "") : null;
  const chosen = filterSectionsByPages(sections, pageList);
  const texts = (from: Section[]) => new Map([...documentPages(from)].map(([n, p]) => [n, p.text]));

  let spans: Span[][];
  if (mode === "abstract") {
    const all = texts(chosen);
    spans = segments.map((s) => matchSummary(spoken(s) ?? "", all));
  } else {
    const aligned =
      mode === "read"
        ? alignRead(
            segments.map((s) => (s.script ? stripPageMarkers(renderImages(spoken(s)!, "strip")) : null)),
            texts(fileType === "pdf" ? forListening(chosen) : chosen)
          )
        : [];
    spans = segments.map((s, i) => (aligned[i]?.length && !isHeard(s.pages) ? aligned[i] : savedSpans(s.pages) ?? []));
  }
  return segments.map((s, i) => ({
    idx: s.idx,
    pages: spans[i].map(({ page, from }) => ({
      page,
      image: pages.get(page)?.image ?? "",
      from: Math.round(from * 1000) / 1000,
      fill: pages.get(page)?.end ?? fillOf(pages.get(page)?.text ?? "", fileType),
    })),
  }));
}
