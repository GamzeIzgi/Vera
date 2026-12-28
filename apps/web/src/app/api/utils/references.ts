// Footnotes, reference lists and running page headers of a PDF: right on paper, tiring
// to listen to ("Accessed January 27, 2026"), and long lists even became parts of their own.
//
// Everything here is careful on purpose: a line is only left out when it clearly is a
// source note. When in doubt it stays and is read.

const PAGE_MARKER = /^\[\[P:(\d+)\]\]$/;
const IMAGE_MARKER = /^\[\[IMG:/;

const MONTH = "\\p{L}{3,10}\\.?";
// "Accessed January 27, 2026", "Abgerufen am 3. Mai 2026", "Erişim: 3 Mayıs 2026"
const ACCESSED = new RegExp(
  `\\b(accessed|retrieved|abgerufen|zugriff|consulté|consultado|consultato|geraadpleegd|dostęp|diakses|erişim|acessado)\\b[^.]{0,25}?(${MONTH}\\s*\\d|\\d{1,2}[./]?\\s*${MONTH}|\\d{1,2}[./]\\d{1,2}[./]\\d{2,4})`,
  "iu"
);
const LINK = /https?:\/\/|\bdoi:\s*10\./i;
// How an entry starts: "7 Robbins J.", "[7] …", "7. …", "→ …"
const ENTRY_START = /^(\[\d{1,3}\]|\d{1,3}\.?|→)\s+\S/u;
const HEADING =
  /^(references?|bibliography|works cited|sources|endnotes|literaturverzeichnis|literatur|quellen|quellenverzeichnis|kaynakça|kaynaklar|bibliographie|références|bibliografía|referencias|bibliografia|riferimenti|referências|literatuur|bronnen|daftar pustaka)\s*:?$/i;
const MAX_ENTRY_LINES = 5;

// Index of the line where the block of source notes at the end of these lines starts,
// or lines.length. The block reaches the end, and every entry in it is a source.
function notesStart(lines: string[]): number {
  let found = lines.length;
  let end = lines.length; // the entries from here on are sources
  let size = 0;
  let accessed = 0;
  let entries = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i]) continue;
    size++;
    if (size > MAX_ENTRY_LINES) break;
    if (!ENTRY_START.test(lines[i])) continue;
    const entry = lines.slice(i, end).filter(Boolean).join(" ");
    const hasDate = ACCESSED.test(entry);
    if (!hasDate && !LINK.test(entry)) {
      // A wrapped line can start with a number ("27 January …"): look further up.
      continue;
    }
    entries++;
    if (hasDate) accessed++;
    end = i;
    size = 0;
    // Links alone also occur in instructions ("1 Open https://…"): most entries must
    // say when the source was accessed.
    if (accessed > entries / 2) found = i;
  }
  while (found > 0 && found < lines.length) {
    let k = found - 1;
    while (k >= 0 && !lines[k]) k--;
    if (k < 0 || !HEADING.test(lines[k])) break;
    found = k;
  }
  return found;
}

/** Leaves out the footnotes and reference lists at the bottom of each page. */
export function withoutReferences(text: string): string {
  const out: string[] = [];
  let page: string[] = [];
  const flush = () => {
    out.push(...page.slice(0, notesStart(page.map((l) => l.trim()))));
    page = [];
  };
  for (const line of text.replace(/\r/g, "").split("\n")) {
    if (PAGE_MARKER.test(line.trim())) {
      flush();
      out.push(line);
    } else page.push(line);
  }
  flush();
  return out.join("\n");
}

const NUMBERED = /^(?:(\d{1,4})\s+(\D.*)|(.*\D)\s+(\d{1,4}))$/;
const numbered = (line: string) => {
  const m = line.match(NUMBERED);
  if (!m) return null;
  const words = (m[2] ?? m[3]).trim();
  if (words.split(/\s+/).length < 4) return null; // "Step 3", "Chapter 3" are content
  return { number: Number(m[1] ?? m[4]), words: words.toLowerCase().replace(/\s+/g, " ") };
};

/**
 * Leaves out running headers and footers that carry the page number
 * ("5 ©2026 Publisher Title of the report"): the same words at the top or bottom of at
 * least three pages, with a number that grows with the page.
 */
export function withoutPageHeaders(texts: string[]): string[] {
  type Place = { text: number; line: number; key: string; page: number };
  const places: Place[] = [];
  const split = texts.map((t) => t.replace(/\r/g, "").split("\n"));
  let page = 0;
  split.forEach((lines, text) => {
    let block: number[] = [];
    const flush = () => {
      for (const i of new Set([...block.slice(0, 2), ...block.slice(-2)])) {
        const n = numbered(lines[i].trim());
        if (n && page > 0) places.push({ text, line: i, page, key: `${n.words}|${page - n.number}` });
      }
      block = [];
    };
    lines.forEach((line, i) => {
      const l = line.trim();
      const m = l.match(PAGE_MARKER);
      if (m) {
        flush();
        page = Number(m[1]);
      } else if (l && !IMAGE_MARKER.test(l)) block.push(i);
    });
    flush();
  });
  const pages = new Map<string, Set<number>>();
  for (const p of places) pages.set(p.key, (pages.get(p.key) ?? new Set()).add(p.page));
  for (const p of places) if (pages.get(p.key)!.size >= 3) split[p.text][p.line] = "";
  return split.map((lines) => lines.join("\n"));
}

/** A PDF's sections as they should be heard. Falls back to the full text if nothing is left. */
export function forListening<T extends { content: string }>(sections: T[]): T[] {
  const cleaned = withoutPageHeaders(sections.map((s) => s.content || "")).map(withoutReferences);
  const words = (t: string) => t.replace(/\[\[(IMG|P):[^\]]*\]\]/g, "").trim();
  if (!cleaned.some(words)) return sections;
  return sections.map((s, i) => ({ ...s, content: cleaned[i] }));
}
