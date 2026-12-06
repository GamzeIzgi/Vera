// Page selection (Vera v0.6): "anlat sadece 1-3, 5. sayfaları".
//
// At upload, every page/slide starts with a marker line "[[P:<n>]]" in the section text.
// A narration can store a page selection ("1-3, 5"); only those pages are used.
// Markers are always removed before text is spoken or sent to the LLM.

const PAGE_MARKER_RE = /^\[\[P:(\d+)\]\]$/;

export function pageMarker(n: number): string {
  return `[[P:${n}]]`;
}

export function hasPageMarkers(text: string): boolean {
  return /\[\[P:\d+\]\]/.test(text);
}

export function stripPageMarkers(text: string): string {
  return text
    .replace(/^\[\[P:\d+\]\]\s*$/gm, '')
    .replace(/\[\[P:\d+\]\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// "1-3, 5,8 - 10" → [1,2,3,5,8,9,10]. Throws a Turkish message on invalid input.
export function parsePageSpec(spec: string, maxPage: number): number[] {
  const pages = new Set<number>();
  const parts = spec
    .replace(/[–—]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) throw new Error('Page selection is empty');
  for (const part of parts) {
    const m = part.match(/^(\d+)-(\d+)$/) || part.match(/^(\d+)$/);
    if (!m) throw new Error(`Invalid page: "${part}"`);
    const a = Number(m[1]);
    const b = m[2] !== undefined ? Number(m[2]) : a;
    const [from, to] = a <= b ? [a, b] : [b, a];
    if (from < 1 || to > maxPage) {
      throw new Error(`Pages must be between 1 and ${maxPage} ("${part}")`);
    }
    for (let p = from; p <= to; p++) pages.add(p);
  }
  return [...pages].sort((x, y) => x - y);
}

// [1,2,3,5,8,9,10] → "1-3, 5, 8-10"
export function formatPages(pages: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    out.push(i === j ? `${pages[i]}` : `${pages[i]}-${pages[j]}`);
    i = j;
  }
  return out.join(', ');
}

// Keep only the selected pages of sections given IN DOCUMENT ORDER. A page can continue
// into the next section without a new marker, so the current page is carried across.
// Sections left empty are dropped. Page markers are kept (stripped later).
export function filterSectionsByPages<T extends { title: string; content: string }>(
  sections: T[],
  pages: number[] | null
): T[] {
  if (!pages || pages.length === 0) return sections;
  const wanted = new Set(pages);
  let current = 0; // text before the first marker belongs to "page 0" (never selected)
  const result: T[] = [];
  for (const sec of sections) {
    const kept: string[] = [];
    for (const line of sec.content.split('\n')) {
      const m = line.trim().match(PAGE_MARKER_RE);
      if (m) current = Number(m[1]);
      if (wanted.has(current)) kept.push(line);
    }
    const content = kept.join('\n').trim();
    if (stripPageMarkers(content)) result.push({ ...sec, content });
  }
  return result;
}

// Page numbers mentioned by markers in a text, in order (no duplicates).
export function pagesIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\[\[P:(\d+)\]\]/g)) {
    const n = Number(m[1]);
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

// Split a section into parts along PAGE boundaries (Vera v0.6.2), so a page's content
// isn't cut in the middle when it can be avoided:
// - consecutive pages are grouped while the part stays within maxChars;
// - a page up to hardMax characters stays whole in its own part;
// - only a longer page is cut (with `splitter`), and each piece keeps its page marker.
// Every part starts with the marker of its page, so later steps know which page it is.
// `startPage` is the page the section starts on when it has no marker at its top
// (sections can begin in the middle of a page). Returns the last page seen too.
export function splitByPages(
  text: string,
  maxChars: number,
  hardMax: number,
  splitter: (t: string, max: number) => string[],
  startPage = 0
): { parts: string[]; lastPage: number } {
  const blocks: { page: number; lines: string[] }[] = [];
  let page = startPage;
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const m = line.trim().match(PAGE_MARKER_RE);
    if (m) {
      page = Number(m[1]);
      blocks.push({ page, lines: [] });
      continue;
    }
    if (blocks.length === 0) blocks.push({ page, lines: [] });
    blocks[blocks.length - 1].lines.push(line);
  }

  const withMarker = (p: number, body: string) =>
    p > 0 ? `${pageMarker(p)}\n${body}` : body;
  const parts: string[] = [];
  let cur = '';
  let curLen = 0;
  const flush = () => {
    if (cur.trim()) parts.push(cur.trim());
    cur = '';
    curLen = 0;
  };
  for (const b of blocks) {
    const body = b.lines.join('\n').trim();
    if (!body) continue;
    const len = body.length;
    if (len > hardMax) {
      flush();
      for (const piece of splitter(body, maxChars)) parts.push(withMarker(b.page, piece));
      continue;
    }
    if (curLen > 0 && curLen + 2 + len > maxChars) flush();
    cur = cur ? `${cur}\n\n${withMarker(b.page, body)}` : withMarker(b.page, body);
    curLen += (curLen ? 2 : 0) + len;
  }
  flush();
  return { parts, lastPage: page };
}
