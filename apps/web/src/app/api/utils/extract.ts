// Text extraction for PDF and PPTX + logical section splitting.
// PDF: text per page (pdf-parse). PPTX: text + speaker notes per slide (jszip + xml parsing).

import { existsSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { pageMarker, pagesIn } from "./pages";
import { findHeading } from "./titles";
import { extractDocx, extractPlain } from "./extract-flow";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
  notes?: string; // speaker notes (pptx)
}

export type DocFileType = "pdf" | "pptx" | "docx" | "txt" | "md" | "rtf" | "web" | "images";
export const DOC_FILE_TYPES: DocFileType[] = ["pdf", "pptx", "docx", "txt", "md", "rtf", "web", "images"];
// Formats with real pages/slides; the others are cut into numbered sections.
export const PAGED_FILE_TYPES: DocFileType[] = ["pdf", "pptx", "images"];

export interface ExtractedDoc {
  fileType: DocFileType;
  pages: ExtractedPage[];
  // PDF: total number of pages (also those without a text layer).
  totalPages?: number;
}

function decodeXmlText(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function cleanText(raw: string): string {
  return raw
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// pdf-parse on serverless hosting (Vercel = the published app): the worker module must be
// loaded BEFORE pdf-parse, its CanvasFactory passed to every PDFParse, and the worker set
// explicitly. Without this it works in preview but fails when published.
// (pdf-parse docs/troubleshooting.md; next.config.js keeps pdf-parse and @napi-rs/canvas external)
let workerConfigured = false;
export async function loadPdfParse() {
  const worker = await import("pdf-parse/worker");
  const { PDFParse } = await import("pdf-parse");
  if (!workerConfigured) {
    try {
      PDFParse.setWorker(worker.getData());
    } catch (e) {
      console.warn("pdf-parse setWorker failed, using default worker", e);
    }
    workerConfigured = true;
  }
  return { PDFParse, CanvasFactory: worker.CanvasFactory };
}

// Hosting servers have no fonts installed: text in a PDF that doesn't carry its own fonts
// was drawn as nothing (blank page images). pdf.js's own replacement fonts are used for the
// standard ones (Helvetica, Arial, Times…), and Liberation Sans for any other.
// next.config.js puts these files next to the function (outputFileTracingIncludes).
let fontsDir: string | null | undefined;
export async function pdfFontOptions() {
  if (fontsDir === undefined) {
    const base = ["node_modules", "../../node_modules"]
      .map((dir) => path.join(process.cwd(), dir, "pdfjs-dist"))
      .find((dir) => existsSync(path.join(dir, "standard_fonts")));
    fontsDir = base ?? null;
    if (!base) console.error("PDF fonts not found: pages may be drawn without text");
    else {
      const { GlobalFonts } = await import("@napi-rs/canvas");
      for (const style of ["Regular", "Bold", "Italic", "BoldItalic"]) {
        const file = path.join(base, "standard_fonts", `LiberationSans-${style}.ttf`);
        for (const name of ["Liberation Sans", "sans-serif", "serif", "monospace"]) GlobalFonts.registerFromPath(file, name);
      }
    }
  }
  if (!fontsDir) return {};
  return {
    standardFontDataUrl: path.join(fontsDir, "standard_fonts") + "/",
    cMapUrl: path.join(fontsDir, "cmaps") + "/",
    cMapPacked: true,
    useSystemFonts: false,
  };
}

export async function extractPdf(buffer: Buffer): Promise<ExtractedDoc> {
  // pdf-parse v2 class API — no default function export.
  const { PDFParse, CanvasFactory } = await loadPdfParse();
  const parser = new PDFParse({ data: new Uint8Array(buffer), CanvasFactory });
  try {
    const result = await parser.getText();
    const pages: ExtractedPage[] = [];
    for (const p of result.pages) {
      const text = cleanText(p.text || "");
      if (!text) continue; // skip empty pages
      pages.push({ pageNumber: p.num, text });
    }
    const totalPages = result.pages.reduce((m, p) => Math.max(m, p.num), 0);
    return { fileType: "pdf", pages, totalPages };
  } finally {
    await parser.destroy();
  }
}

export async function extractPptx(buffer: Buffer): Promise<ExtractedDoc> {
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)/)![1], 10);
      const nb = parseInt(b.match(/slide(\d+)/)![1], 10);
      return na - nb;
    });

  const pages: ExtractedPage[] = [];
  for (let i = 0; i < slideFiles.length; i++) {
    const slideXml = await zip.files[slideFiles[i]].async("string");
    const texts: string[] = [];
    const re = /<a:t>([^<]*)<\/a:t>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(slideXml)) !== null) {
      if (m[1].trim()) texts.push(decodeXmlText(m[1].trim()));
    }

    // speaker notes
    const num = slideFiles[i].match(/slide(\d+)/)![1];
    const notesFile = zip.files[`ppt/notesSlides/notesSlide${num}.xml`];
    let notes: string | undefined;
    if (notesFile) {
      const notesXml = await notesFile.async("string");
      const noteTexts: string[] = [];
      let nm: RegExpExecArray | null;
      const nre = /<a:t>([^<]*)<\/a:t>/g;
      while ((nm = nre.exec(notesXml)) !== null) {
        if (nm[1].trim()) noteTexts.push(decodeXmlText(nm[1].trim()));
      }
      const joined = noteTexts.join(" ").trim();
      if (joined) notes = joined;
    }

    pages.push({ pageNumber: i + 1, text: cleanText(texts.join("\n")), notes });
  }
  return { fileType: "pptx", pages };
}

export async function extractDocument(
  buffer: Buffer,
  fileType: Exclude<DocFileType, "web" | "images">
): Promise<ExtractedDoc> {
  if (fileType === "pdf") return extractPdf(buffer);
  if (fileType === "pptx") return extractPptx(buffer);
  if (fileType === "docx") return extractDocx(buffer);
  return extractPlain(buffer, fileType);
}

// ---------- Section splitting ----------

export interface DraftSection {
  title: string;
  content: string;
  wordCount: number;
}

function countWords(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

// PDF: split by headings (short lines) or ~800-1200 words.
// PDF: group the text into sections of ~900 words, page by page and paragraph by
// paragraph. No text is ever dropped (the old heading-based split threw away every
// piece shorter than 30 words, which lost most of brochure-style PDFs).
const SECTION_TARGET_WORDS = 900;
const SECTION_MAX_WORDS = 1400;
const SECTION_MIN_LAST_WORDS = 150;

// The first line near the top that looks like a heading is the title; otherwise the
// section is named after the page it starts on (see titles.ts).
function guessTitle(content: string, fallback: string): string {
  const heading = findHeading(content);
  if (heading) return heading;
  const first = pagesIn(content)[0];
  return first ? `Page ${first}` : fallback;
}

// Split a block that is longer than maxWords into pieces on line boundaries.
function splitLongBlock(block: string, maxWords: number): string[] {
  if (countWords(block) <= maxWords) return [block];
  const out: string[] = [];
  let cur: string[] = [];
  let curWords = 0;
  for (const line of block.split("\n")) {
    const w = countWords(line);
    if (curWords + w > maxWords && cur.length > 0) {
      out.push(cur.join("\n"));
      cur = [];
      curWords = 0;
    }
    cur.push(line);
    curWords += w;
  }
  if (cur.length) out.push(cur.join("\n"));
  return out;
}

export function splitPdfIntoSections(pages: ExtractedPage[]): DraftSection[] {
  // Paragraph blocks in reading order
  const blocks: string[] = [];
  for (const page of pages) {
    blocks.push(pageMarker(page.pageNumber)); // page start, for page selection
    for (const para of (page.text || "").split(/\n{2,}/)) {
      const t = para.trim();
      if (t) blocks.push(...splitLongBlock(t, SECTION_TARGET_WORDS));
    }
  }
  if (blocks.length === 0) return [];

  const sections: DraftSection[] = [];
  let cur: string[] = [];
  let curWords = 0;
  const flush = () => {
    if (cur.length === 0) return;
    const content = cur.join("\n\n");
    sections.push({
      title: guessTitle(content, sections.length === 0 ? "Introduction" : `Section ${sections.length + 1}`),
      content,
      wordCount: curWords,
    });
    cur = [];
    curWords = 0;
  };
  for (const block of blocks) {
    const w = countWords(block);
    if (curWords > 0 && curWords + w > SECTION_MAX_WORDS) flush();
    cur.push(block);
    curWords += w;
    if (curWords >= SECTION_TARGET_WORDS) flush();
  }
  // A very short last piece is merged into the previous section.
  if (
    cur.length > 0 &&
    curWords < SECTION_MIN_LAST_WORDS &&
    sections.length > 0
  ) {
    const prev = sections[sections.length - 1];
    prev.content += "\n\n" + cur.join("\n\n");
    prev.wordCount += curWords;
    cur = [];
    curWords = 0;
  }
  flush();
  return sections;
}

// PPTX: group 3-6 slides per section.
export function splitPptxIntoSections(pages: ExtractedPage[]): DraftSection[] {
  const sections: DraftSection[] = [];
  let group: ExtractedPage[] = [];
  let groupWords = 0;

  const flush = () => {
    if (group.length === 0) return;
    const firstLine = group[0].text
      .split("\n")
      .find((l) => l.trim() && !l.startsWith("[[IMG:"));
    const title = firstLine?.slice(0, 80) || `Slide ${group[0].pageNumber}`;
    const content = group
      .map((p) => {
        let t = `${pageMarker(p.pageNumber)}\n--- Slide ${p.pageNumber} ---\n${p.text}`;
        if (p.notes) t += `\n[Speaker notes: ${p.notes}]`;
        return t;
      })
      .join("\n\n");
    sections.push({ title, content, wordCount: groupWords });
    group = [];
    groupWords = 0;
  };

  for (const page of pages) {
    const w = countWords(page.text + " " + (page.notes || ""));
    group.push(page);
    groupWords += w;
    if (group.length >= 4 && (groupWords > 500 || group.length >= 6)) {
      flush();
    }
  }
  flush();
  return sections;
}