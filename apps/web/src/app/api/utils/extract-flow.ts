// Text extraction for "flowing" documents without fixed pages (Vera v0.8):
// Word (.docx), plain text (.txt), Markdown (.md), RTF (.rtf) and web pages.
//
// They have no pages, so the text is cut into numbered parts at headings (and at
// ~700 words when there is no heading for a while). Each part is treated like a page:
// it gets a page marker, and "page selection" becomes "section selection" in the UI.
//
// Word pictures and charts are left as tokens in the text ("[[DOCX:rId5]]") and turned
// into image markers by attachVisuals (images.ts).

import JSZip from "jszip";
import type { ExtractedDoc, ExtractedPage } from "./extract";

export type FlowFileType = "docx" | "txt" | "md" | "rtf" | "web";

export interface FlowBlock {
  text: string;
  heading?: boolean;
}

const PART_TARGET_WORDS = 700;
const PART_MIN_WORDS = 120; // a heading starts a new part only after this many words

const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

// Blocks → numbered "pages" (parts), cut at headings and at ~700 words.
export function blocksToPages(blocks: FlowBlock[]): ExtractedPage[] {
  const pages: ExtractedPage[] = [];
  let cur: string[] = [];
  let words = 0;
  const flush = () => {
    const text = cur.join("\n\n").trim();
    if (text) pages.push({ pageNumber: pages.length + 1, text });
    cur = [];
    words = 0;
  };
  for (const b of blocks) {
    const t = b.text.trim();
    if (!t) continue;
    const w = countWords(t);
    if (b.heading && words >= PART_MIN_WORDS) flush();
    else if (words > 0 && words + w > PART_TARGET_WORDS * 1.3) flush();
    cur.push(t);
    words += w;
    if (!b.heading && words >= PART_TARGET_WORDS) flush();
  }
  flush();
  return pages;
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

// ---------- Word (.docx) ----------

const HEADING_STYLE_RE = /^(heading|title|subtitle|başlık|baslik|überschrift|titre|titolo|título|kop|nagłówek)/i;

export async function extractDocx(buffer: Buffer): Promise<ExtractedDoc> {
  const zip = await JSZip.loadAsync(buffer);
  const main = zip.files["word/document.xml"];
  if (!main) throw new Error("word/document.xml missing (not a Word document)");
  const xml = await main.async("string");

  // Style id → is it a heading? (custom style ids often differ from their names)
  const headingStyles = new Set<string>();
  const stylesFile = zip.files["word/styles.xml"];
  if (stylesFile) {
    const styles = await stylesFile.async("string");
    for (const m of styles.matchAll(/<w:style\b[^>]*w:styleId="([^"]+)"[^>]*>([\s\S]*?)<\/w:style>/g)) {
      const name = m[2].match(/<w:name w:val="([^"]+)"/)?.[1] ?? "";
      if (HEADING_STYLE_RE.test(m[1]) || HEADING_STYLE_RE.test(name) || /<w:outlineLvl /.test(m[2]))
        headingStyles.add(m[1]);
    }
  }

  const body = xml.match(/<w:body>([\s\S]*)<\/w:body>/)?.[1] ?? xml;
  const blocks: FlowBlock[] = [];
  // Paragraphs in document order (also inside tables and text boxes).
  for (const p of body.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
    const inner = p[1];
    const style = inner.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? "";
    const heading =
      headingStyles.has(style) || HEADING_STYLE_RE.test(style) || /<w:outlineLvl /.test(inner);
    let text = "";
    // Runs, tabs, breaks and visuals, in order.
    for (const t of inner.matchAll(
      /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>|<a:blip\b[^>]*r:embed="([^"]+)"|<c:chart\b[^>]*r:id="([^"]+)"/g
    )) {
      if (t[1] !== undefined) text += decodeXml(t[1]);
      else if (t[0].startsWith("<w:tab")) text += " ";
      else if (t[0].startsWith("<w:br")) text += "\n";
      else if (t[2]) text += `\n[[DOCX:${t[2]}]]\n`;
      else if (t[3]) text += `\n[[DOCX:${t[3]}]]\n`;
    }
    text = text.replace(/[ \t]+/g, " ").trim();
    if (text) blocks.push({ text, heading: heading && text.length < 200 });
  }
  return { fileType: "docx", pages: blocksToPages(blocks) };
}

// ---------- plain text, Markdown, RTF ----------

// UTF-8, or Windows-1252/1254 when the bytes are not valid UTF-8.
export function decodeText(buffer: Buffer): string {
  let text = new TextDecoder("utf-8").decode(buffer);
  const bad = (text.match(/�/g) || []).length;
  if (bad > 3) {
    const sample = buffer.toString("latin1");
    // Turkish ğ/ş/ı in Windows-1254 sit where 1252 has ð/þ/ý.
    text = new TextDecoder(/[ðþýÐÞÝ]/.test(sample) ? "windows-1254" : "windows-1252").decode(buffer);
  }
  return text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
}

export function textToBlocks(text: string): FlowBlock[] {
  return text
    .split(/\n\s*\n/)
    .map((para) => para.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .map((t) => ({
      text: t,
      // A short line without final punctuation, in capitals or numbered, looks like a heading.
      heading:
        t.length < 90 &&
        !/[.!?:;,]$/.test(t) &&
        (t === t.toLocaleUpperCase() || /^\d+(\.\d+)*\.?\s/.test(t)),
    }));
}

export function markdownToBlocks(md: string): FlowBlock[] {
  const blocks: FlowBlock[] = [];
  let para: string[] = [];
  let inCode = false;
  const flush = () => {
    if (para.length) blocks.push({ text: para.join(" ") });
    para = [];
  };
  for (const raw of md.split("\n")) {
    const line = raw.trimEnd();
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode; // code blocks are not read aloud
      flush();
      continue;
    }
    if (inCode) continue;
    const h = line.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/);
    if (h) {
      flush();
      blocks.push({ text: cleanInlineMarkdown(h[1]), heading: true });
      continue;
    }
    if (!line.trim() || /^\s*([-*_]\s*){3,}$/.test(line)) {
      flush();
      continue;
    }
    const item = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (item) {
      flush();
      blocks.push({ text: cleanInlineMarkdown(item[1]) });
      continue;
    }
    if (/^\s*\|/.test(line)) {
      // table row: cells joined; separator rows dropped
      if (/^\s*\|?\s*:?-{2,}/.test(line)) continue;
      flush();
      const cells = line.split("|").map((c) => cleanInlineMarkdown(c.trim())).filter(Boolean);
      if (cells.length) blocks.push({ text: cells.join(", ") });
      continue;
    }
    para.push(cleanInlineMarkdown(line.replace(/^\s*>\s?/, "")));
  }
  flush();
  return blocks.filter((b) => b.text);
}

function cleanInlineMarkdown(s: string): string {
  return s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1") // images → alt text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links → link text
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/<[^>]+>/g, "")
    .trim();
}

// RTF → plain text: control words dropped, \par → paragraph, \'hh and \uN decoded,
// font/colour/style tables and other "destination" groups skipped.
export function rtfToText(rtf: string): string {
  const cp = Number(rtf.match(/\\ansicpg(\d+)/)?.[1] ?? 1252);
  const decoder = new TextDecoder(`windows-${[1250, 1251, 1252, 1253, 1254].includes(cp) ? cp : 1252}`);
  const SKIP = /^(fonttbl|colortbl|stylesheet|info|pict|header|footer|headerl|headerr|footerl|footerr|listtable|listoverridetable|rsidtbl|generator|themedata|colorschememapping|latentstyles|datastore|xmlnstbl|mmathPr|fldinst|object)$/;
  let out = "";
  let i = 0;
  const stack: { skip: boolean; uc: number }[] = [];
  let skip = false;
  let uc = 1;
  let pendingSkipChars = 0;
  while (i < rtf.length) {
    const c = rtf[i];
    if (c === "{") {
      stack.push({ skip, uc });
      i++;
      if (rtf.startsWith("\\*", i)) skip = true;
      continue;
    }
    if (c === "}") {
      const s = stack.pop();
      if (s) ({ skip, uc } = s);
      i++;
      continue;
    }
    if (c === "\\") {
      const next = rtf[i + 1];
      if (next === "'") {
        const hex = rtf.substr(i + 2, 2);
        if (!skip) {
          if (pendingSkipChars > 0) pendingSkipChars--;
          else out += decoder.decode(Buffer.from([parseInt(hex, 16)]));
        }
        i += 4;
        continue;
      }
      if (next === "\\" || next === "{" || next === "}") {
        if (!skip) out += next;
        i += 2;
        continue;
      }
      const m = rtf.slice(i).match(/^\\([a-zA-Z]+)(-?\d+)? ?/);
      if (!m) {
        if (next === "~" && !skip) out += " ";
        i += 2;
        continue;
      }
      const word = m[1];
      const arg = m[2] !== undefined ? Number(m[2]) : null;
      i += m[0].length;
      if (SKIP.test(word)) {
        skip = true;
        continue;
      }
      if (skip) continue;
      if (word === "par" || word === "line" || word === "sect" || word === "page") out += "\n\n";
      else if (word === "tab" || word === "cell") out += " ";
      else if (word === "row") out += "\n";
      else if (word === "uc" && arg !== null) uc = arg;
      else if (word === "u" && arg !== null) {
        out += String.fromCharCode(arg < 0 ? arg + 65536 : arg);
        pendingSkipChars = uc;
      }
      continue;
    }
    if (c === "\n" || c === "\r") {
      i++;
      continue;
    }
    if (!skip) {
      if (pendingSkipChars > 0) pendingSkipChars--;
      else out += c;
    }
    i++;
  }
  return out.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function extractPlain(buffer: Buffer, fileType: "txt" | "md" | "rtf"): ExtractedDoc {
  const raw = fileType === "rtf" ? buffer.toString("latin1") : decodeText(buffer);
  const blocks =
    fileType === "md"
      ? markdownToBlocks(raw)
      : textToBlocks(fileType === "rtf" ? rtfToText(raw) : raw);
  return { fileType, pages: blocksToPages(blocks) };
}

// ---------- web pages ----------

const DROP_SELECTOR =
  "script,style,noscript,template,svg,canvas,iframe,form,button,nav,header,footer,aside," +
  "[role=navigation],[role=banner],[role=contentinfo],[role=complementary],[aria-hidden=true]," +
  ".nav,.navbar,.menu,.footer,.header,.sidebar,.cookie,.cookies,.advert,.ads,.ad,.share,.social,.comments,.newsletter,.related," +
  // Wikipedia and similar: footnote marks, edit links, reference lists, info and nav boxes, captions
  "sup.reference,.mw-editsection,.reflist,ol.references,.references,.navbox,.vertical-navbox,.infobox,.hatnote," +
  ".ambox,.metadata,.mw-empty-elt,.noprint,.thumbcaption,figcaption,.gallery,.toc,#toc";

// Back matter that is not worth reading aloud: everything from such a heading on is left out.
const BACK_MATTER_RE =
  /^(see also|notes|references|citations|sources|footnotes|further reading|external links|bibliography|works cited|kaynakça|kaynaklar|notlar|ayrıca bakınız|dış bağlantılar|einzelnachweise|literatur|weblinks|anmerkungen|siehe auch|quellen|notes et références|références|liens externes|bibliographie|voir aussi|referencias|notas|enlaces externos|véase también|bibliografía|note|bibliografia|voci correlate|collegamenti esterni|referências|ligações externas|veja também|bronnen|referenties|externe links|zie ook|przypisy|bibliografia|linki zewnętrzne|zobacz też|referensi|pranala luar|lihat pula)$/i;

// The main article of an HTML page: title + heading/paragraph blocks.
export async function extractHtml(
  html: string,
  pageUrl: string
): Promise<{ title: string; doc: ExtractedDoc }> {
  // jsdom ships no types here; only the parts used below are typed.
  const { JSDOM } = (await import("jsdom")) as unknown as {
    JSDOM: new (
      html: string,
      opts: { url: string }
    ) => { window: { document: Document; close: () => void } };
  };
  const dom = new JSDOM(html, { url: pageUrl });
  const document = dom.window.document;
  const title =
    document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ||
    document.querySelector("h1")?.textContent?.trim() ||
    document.title?.trim() ||
    new URL(pageUrl).hostname;
  for (const el of Array.from(document.querySelectorAll(DROP_SELECTOR))) el.remove();

  // Main container: <article>/<main>, else the element holding the most paragraph text.
  const candidates = Array.from(document.querySelectorAll("article, main, [role=main]"));
  let root: Element | null = null;
  let best = 0;
  const textOfParas = (el: Element) =>
    Array.from(el.querySelectorAll("p")).reduce((n, p) => n + (p.textContent || "").trim().length, 0);
  for (const el of candidates) {
    const n = textOfParas(el);
    if (n > best) {
      best = n;
      root = el;
    }
  }
  if (!root || best < 500) {
    const scores = new Map<Element, number>();
    for (const p of Array.from(document.querySelectorAll("p"))) {
      const len = (p.textContent || "").trim().length;
      if (len < 40 || !p.parentElement) continue;
      scores.set(p.parentElement, (scores.get(p.parentElement) ?? 0) + len);
      const gp = p.parentElement.parentElement;
      if (gp) scores.set(gp, (scores.get(gp) ?? 0) + len / 2);
    }
    for (const [el, n] of scores) if (n > best) {
      best = n;
      root = el;
    }
  }
  const main: Element = root ?? document.body;

  const blocks: FlowBlock[] = [];
  for (const el of Array.from(main.querySelectorAll("h1,h2,h3,h4,p,li,blockquote,pre,td,figcaption"))) {
    // Skip containers whose text also appears in a nested block we visit.
    if (el.tagName !== "P" && el.querySelector("p,li")) continue;
    const text = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (!text || text.length < 2) continue;
    const heading = /^H[1-4]$/.test(el.tagName);
    if (heading && BACK_MATTER_RE.test(text.replace(/\[edit\]$/i, "").trim())) break;
    blocks.push({ text, heading });
  }
  // Drop the title if it is repeated as the first heading.
  if (blocks[0]?.heading && blocks[0].text === title) blocks.shift();
  dom.window.close();
  return { title, doc: { fileType: "web", pages: blocksToPages(blocks) } };
}
