// Titles for sections and listening parts.
//
// PDFs give no real headings, only lines of text, so a title is guessed from the text.
// The old guess took any short line, which picked up chart axes ("−40% −20% 0% 20%"),
// broken sentence starts ("their organization's growth and transformation by") and
// running page headers. A line now has to look like a heading; otherwise the part is
// named after its pages ("Page 24", "Pages 24–25"), which is always true and useful.

import { pagesIn } from "./pages";

// Last words that mean the line is the start of a sentence, not a heading.
const DANGLING_END =
  /\b(and|or|of|the|a|an|to|in|for|by|with|on|at|from|as|that|which|than|into|is|are|was|were|ve|ile|için|veya|bir|und|oder|der|die|das|den|dem|des|von|mit|für|zu|im|et|de|la|le|les|du|y|el|los|las|del|e|o|di|il)$/i;

// Captions and notes under charts and tables.
const CAPTION_START =
  /^(figure|fig\.|table|source|sources|note|notes|chart|exhibit|box|abbildung|tabelle|quelle|şekil|tablo|kaynak|grafik)\b/i;

// Names given when nothing better was found (older documents have them stored).
const GENERIC_TITLE = /^(section|part|introduction|slide)(\s+\d+)?$/i;

export function normTitle(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isGenericTitle(s: string): boolean {
  return GENERIC_TITLE.test(s.trim());
}

// Does this line look like a heading?
export function isGoodTitle(line: string): boolean {
  const l = line.trim().replace(/\s+/g, " ");
  if (l.length < 3 || l.length > 80) return false;
  if (l.startsWith("[[")) return false; // page/image markers
  const words = l.split(" ");
  if (words.length > 10) return false;
  if (/[.!?:;,]$/.test(l)) return false;
  if (CAPTION_START.test(l)) return false;
  if (DANGLING_END.test(l)) return false;
  // Starts with a capital letter, or a section number followed by a capital ("2.1 Jobs").
  if (!/^(\p{Lu}|\d+(\.\d+)*\.?\s+\p{Lu})/u.test(l)) return false;
  // Mostly letters (not numbers, percentages or symbols).
  const nonSpace = l.replace(/\s/g, "");
  const letters = (nonSpace.match(/\p{L}/gu) || []).length;
  if (letters / nonSpace.length < 0.6) return false;
  // At least one real word.
  if (!words.some((w) => (w.match(/\p{L}/gu) || []).length >= 3)) return false;
  if (/^(section|part|slide)\s+\d+$/i.test(l)) return false;
  return true;
}

// Short lines that appear on 3 or more different pages: running headers and footers
// ("Future of Jobs Report 2027", "Page 12"), never a title.
export function repeatedLines(texts: string[]): Set<string> {
  const pagesByLine = new Map<string, Set<number>>();
  let page = 0;
  for (const text of texts) {
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      const m = line.match(/^\[\[P:(\d+)\]\]$/);
      if (m) {
        page = Number(m[1]);
        continue;
      }
      if (!line || line.length > 80) continue;
      const key = normTitle(line);
      let set = pagesByLine.get(key);
      if (!set) pagesByLine.set(key, (set = new Set()));
      set.add(page);
    }
  }
  const out = new Set<string>();
  for (const [key, set] of pagesByLine) if (set.size >= 3) out.add(key);
  return out;
}

// A line followed by two more heading-like lines is a row of a list, table or chart
// ("Nurses / Full stack engineers / Big data specialists"), not a heading.
function startsList(lines: string[], i: number): boolean {
  if (/^\d+(\.\d+)+\.?\s/.test(lines[i])) return false; // "2.1 Jobs" is a heading
  // A row is heading-like and is not a sentence that wraps onto a lowercase line.
  const row = (k: number) =>
    k < lines.length && isGoodTitle(lines[k]) && !/^[\p{Ll}(,]/u.test(lines[k + 1] ?? "");
  return row(i + 1) && row(i + 2);
}

// The first heading near the top of a text, or null.
export function findHeading(text: string, repeated: Set<string> = new Set()): string | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("[[P:") && !l.startsWith("[[IMG:"));
  for (let i = 0; i < Math.min(lines.length, 8); i++) {
    const l = lines[i].replace(/\s+/g, " ");
    const next = lines[i + 1];
    if (!isGoodTitle(l) || repeated.has(normTitle(l))) continue;
    // Once a list begins, the lines after it are its rows: no heading here.
    if (startsList(lines, i)) return null;
    // A sentence wrapped by the PDF continues on the next line in lowercase → not a title.
    if (next && /^[a-zçğıöşüäàéèß(,]/.test(next)) continue;
    return l;
  }
  return null;
}

// "Page 24" / "Pages 24–26" from the page markers in a text ("" when it has none).
export function pagesLabel(text: string): string {
  const pages = pagesIn(text).filter((p) => p > 0);
  if (pages.length === 0) return "";
  const lo = Math.min(...pages);
  const hi = Math.max(...pages);
  return lo === hi ? `Page ${lo}` : `Pages ${lo}–${hi}`;
}

// Titles for the parts of a listen, in order. A part is named after the heading it
// starts with; parts without one continue the last heading and say their pages;
// with no heading at all, the pages alone are the name.
export function partTitles(
  parts: { text: string; sectionTitle: string }[],
  repeated: Set<string>
): string[] {
  let last: string | null = null;
  const titles = parts.map(({ text, sectionTitle }, i) => {
    const pages = pagesLabel(text);
    // Only a picture: nothing to name it after, so the page is its name.
    const words = text.replace(/\[\[(IMG|P):[^\]]*\]\]/g, "").trim();
    if (!words && pages) return pages;
    const heading = findHeading(text, repeated);
    if (heading) {
      last = heading;
      return heading;
    }
    const sec =
      sectionTitle &&
      isGoodTitle(sectionTitle) &&
      !isGenericTitle(sectionTitle) &&
      !repeated.has(normTitle(sectionTitle))
        ? sectionTitle.trim()
        : null;
    const base = last ?? sec;
    if (base && pages) return `${base} · ${pages}`;
    if (base) return `${base} (cont.)`;
    return pages || `Part ${i + 1}`;
  });
  return numberRepeats(titles);
}

// "Page 22", "Page 22" → "Page 22", "Page 22 (2)".
export function numberRepeats(titles: string[]): string[] {
  const seen = new Map<string, number>();
  return titles.map((t) => {
    const n = (seen.get(normTitle(t)) ?? 0) + 1;
    seen.set(normTitle(t), n);
    return n > 1 ? `${t} (${n})` : t;
  });
}
