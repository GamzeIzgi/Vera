// Visuals in documents (Vera v0.5).
//
// At upload time: PDF pages are rendered as images, PPTX pictures are taken from the
// slides, PPTX charts are turned into text from their data. Images are uploaded and a
// marker is added to the page/slide text where the visual belongs:
//   [[IMG:<url>]]               → not described yet
//   [[IMG:<url>|<description>]] → described (cached in document_sections.content)
//   [[IMG:<url>|SKIP]]          → nothing worth saying (logo, decoration, text-only page)
// A PDF page's address ends with where its text ends, in percent of the page: "…png#end=52"
// (for the page view, part-pages.ts).
// Descriptions are made later, at the first narration that needs them (see narrate.ts),
// a few per request, so no request runs into the gateway timeout.

import { createHash } from "crypto";
import JSZip from "jszip";
import { upload } from "./upload";
import { loadPdfParse, pdfFontOptions, type ExtractedDoc } from "./extract";

export const MAX_IMAGES_PER_DOCUMENT = 30;
const MIN_IMAGE_BYTES = 8_000;
const MIN_IMAGE_SIDE = 120;
const PDF_SCREENSHOT_WIDTH = 1100;
const UPLOAD_PARALLEL = 4;

export interface ImageAsset {
  data: Buffer;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}

// ---------- markers ----------

const MARKER_RE = /\[\[IMG:([^\]|]+)(?:\|([^\]]*))?\]\]/g;

import { IMAGE_LABEL, type Language } from "./lang";

export function imageMarker(url: string, description?: string): string {
  return description
    ? `[[IMG:${url}|${sanitize(description)}]]`
    : `[[IMG:${url}]]`;
}

function sanitize(desc: string): string {
  return desc
    .replace(/\]\]/g, "]")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function countImageMarkers(text: string): number {
  return (text.match(MARKER_RE) || []).length;
}

// URLs of images that still need a description.
export function undescribedImages(text: string): string[] {
  const urls: string[] = [];
  for (const m of text.matchAll(MARKER_RE))
    if (m[2] === undefined) urls.push(m[1]);
  return [...new Set(urls)];
}

// Replace markers for speech or for the LLM prompt.
//  'speak' → "Görsel: …" as its own line (Read mode with visuals on)
//  'llm'   → "[Görsel: …]" (Explain / Abstract)
//  'strip' → removed
export function renderImages(
  text: string,
  how: "speak" | "llm" | "strip",
  language: Language = "tr"
): string {
  const label = IMAGE_LABEL[language] ?? "Image";
  return text
    .replace(MARKER_RE, (_all, _url, desc: string | undefined) => {
      if (how === "strip" || !desc || desc.trim().toUpperCase() === "SKIP")
        return "";
      return how === "speak"
        ? `\n${label}: ${desc.trim()}\n`
        : `[${label}: ${desc.trim()}]`;
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// The labels of a chart are also text on its page ("Mon", "Tue", …). Once the chart is
// described aloud they would be read again, one by one. Left out: three or more short lines
// in a row, without an end of sentence, whose words have all been said in the description.
export function withoutChartLabels(text: string): string {
  const wordsIn = (t: string) => t.toLowerCase().match(/\p{L}+/gu) ?? [];
  const lines = text.split("\n");
  let said: string[] = []; // words of the descriptions of this page
  let run: number[] = [];
  const close = () => {
    if (run.length >= 3) for (const i of run) lines[i] = "";
    run = [];
  };
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    if (/^\[\[P:\d+\]\]$/.test(line)) {
      close();
      said = [];
      return;
    }
    const descriptions = [...line.matchAll(MARKER_RE)].map((m) => m[2] ?? "");
    if (descriptions.length) {
      close();
      for (const d of descriptions) if (d.trim().toUpperCase() !== "SKIP") said.push(...wordsIn(d));
      return;
    }
    const words = line.split(/\s+/);
    const isLabel =
      said.length > 0 &&
      words.length <= 8 &&
      !/[.!?:;,…]["”’)]?$/.test(line) &&
      wordsIn(line).every((w) => said.some((x) => (w.length < 3 ? x === w : x.startsWith(w))));
    if (isLabel) run.push(i);
    else close();
  });
  close();
  return lines.join("\n");
}

// ---------- image helpers ----------

function imageSize(buf: Buffer): { w: number; h: number } | null {
  // PNG
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  // JPEG: walk segments to a SOF marker
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker)
      ) {
        return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  return null; // unknown (e.g. webp) → size filter is skipped
}

function mimeFromName(name: string): ImageAsset["mimeType"] | null {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "webp") return "image/webp";
  return null; // emf/wmf/svg/gif are not supported by the vision model
}

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

// ---------- PDF: page screenshots ----------

// Returns page number → rendered PNG (first MAX pages).
export async function renderPdfPages(
  buffer: Buffer
): Promise<Map<number, ImageAsset>> {
  const out = new Map<number, ImageAsset>();
  const { PDFParse, CanvasFactory } = await loadPdfParse();
  const parser = new PDFParse({
    data: new Uint8Array(buffer),
    CanvasFactory,
    ...(await pdfFontOptions()),
  });
  try {
    const shots = await parser.getScreenshot({
      first: MAX_IMAGES_PER_DOCUMENT,
      desiredWidth: PDF_SCREENSHOT_WIDTH,
      imageBuffer: true,
      imageDataUrl: false,
    });
    for (const p of shots.pages) {
      if (p.data?.length)
        out.set(p.pageNumber, {
          data: Buffer.from(p.data),
          mimeType: "image/png",
        });
    }
  } finally {
    await parser.destroy().catch(() => {});
  }
  return out;
}

// ---------- PPTX: pictures + charts ----------

export interface SlideVisuals {
  images: ImageAsset[];
  charts: string[]; // already-described chart texts
}

function chartToText(xml: string): string | null {
  const title = [
    ...(xml.match(/<c:title>[\s\S]*?<\/c:title>/)?.[0] ?? "").matchAll(
      /<a:t>([^<]*)<\/a:t>/g
    ),
  ]
    .map((m) => decodeXml(m[1]))
    .join("")
    .trim();
  const series: string[] = [];
  for (const ser of xml.match(/<c:ser>[\s\S]*?<\/c:ser>/g) || []) {
    const name = decodeXml(
      ser.match(/<c:tx>[\s\S]*?<c:v>([^<]*)<\/c:v>/)?.[1] ?? ""
    ).trim();
    const pts = (block: string | undefined) =>
      [
        ...(block ?? "").matchAll(/<c:pt idx="(\d+)">\s*<c:v>([^<]*)<\/c:v>/g),
      ].map((m) => ({
        i: Number(m[1]),
        v: decodeXml(m[2]).trim(),
      }));
    const cats = pts(ser.match(/<c:cat>[\s\S]*?<\/c:cat>/)?.[0]);
    const vals = pts(ser.match(/<c:val>[\s\S]*?<\/c:val>/)?.[0]);
    if (vals.length === 0) continue;
    const pairs = vals.slice(0, 12).map((v) => {
      const c = cats.find((x) => x.i === v.i)?.v;
      const num = Number(v.v);
      const shown = Number.isFinite(num)
        ? String(Math.round(num * 100) / 100)
        : v.v;
      return c ? `${c}: ${shown}` : shown;
    });
    series.push(
      `${name || "Series"} — ${pairs.join(", ")}${vals.length > 12 ? " …" : ""}`
    );
  }
  if (series.length === 0) return null;
  return `Chart${title ? ` "${title}"` : ""}. ${series
    .slice(0, 5)
    .join("; ")}.`;
}

export async function extractPptxVisuals(
  buffer: Buffer
): Promise<Map<number, SlideVisuals>> {
  const zip = await JSZip.loadAsync(buffer);
  const slideNums = Object.keys(zip.files)
    .map((n) => n.match(/^ppt\/slides\/slide(\d+)\.xml$/)?.[1])
    .filter((n): n is string => !!n)
    .map(Number)
    .sort((a, b) => a - b);

  // First pass: collect candidate images per slide and count how often each repeats.
  const perSlide = new Map<number, { hash: string; asset: ImageAsset }[]>();
  const charts = new Map<number, string[]>();
  const repeat = new Map<string, number>();
  for (const [order, num] of slideNums.entries()) {
    const rels = zip.files[`ppt/slides/_rels/slide${num}.xml.rels`];
    if (!rels) continue;
    const relsXml = await rels.async("string");
    const list: { hash: string; asset: ImageAsset }[] = [];
    const chartTexts: string[] = [];
    for (const r of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
      const type = r[0].match(/Type="([^"]+)"/)?.[1] ?? "";
      const target = r[0].match(/Target="([^"]+)"/)?.[1] ?? "";
      const path = "ppt/" + target.replace(/^\.\.\//, "");
      const file = zip.files[path];
      if (!file) continue;
      if (type.endsWith("/image")) {
        const mimeType = mimeFromName(path);
        if (!mimeType) continue;
        const data = Buffer.from(await file.async("uint8array"));
        if (data.length < MIN_IMAGE_BYTES) continue;
        const size = imageSize(data);
        if (size && (size.w < MIN_IMAGE_SIDE || size.h < MIN_IMAGE_SIDE))
          continue;
        const hash = createHash("sha1").update(data).digest("hex");
        if (list.some((x) => x.hash === hash)) continue;
        list.push({ hash, asset: { data, mimeType } });
        repeat.set(hash, (repeat.get(hash) ?? 0) + 1);
      } else if (type.endsWith("/chart")) {
        const text = chartToText(await file.async("string"));
        if (text) chartTexts.push(text);
      }
    }
    perSlide.set(order + 1, list);
    if (chartTexts.length) charts.set(order + 1, chartTexts);
  }

  // Images on 3+ slides are template parts (logos, backgrounds) → skipped.
  const out = new Map<number, SlideVisuals>();
  for (const [slide, list] of perSlide) {
    out.set(slide, {
      images: list
        .filter((x) => (repeat.get(x.hash) ?? 0) < 3)
        .map((x) => x.asset),
      charts: charts.get(slide) ?? [],
    });
  }
  for (const [slide, c] of charts)
    if (!out.has(slide)) out.set(slide, { images: [], charts: c });
  return out;
}

// ---------- attach to the extracted document ----------

async function uploadAll(assets: ImageAsset[]): Promise<(string | null)[]> {
  const urls: (string | null)[] = new Array(assets.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < assets.length) {
      const i = next++;
      try {
        const up = await upload({ buffer: assets[i].data });
        if (!("error" in up) && up.url) urls[i] = up.url;
      } catch (e) {
        console.warn("Image upload failed", e);
      }
    }
  };
  await Promise.all(Array.from({ length: UPLOAD_PARALLEL }, worker));
  return urls;
}

/** How far down a page picture there is something on it (0–1), a page number aside. */
export async function pageEnd(png: Buffer): Promise<number | null> {
  try {
    const { createCanvas, loadImage } = await import("@napi-rs/canvas");
    const img = await loadImage(png);
    const w = 220;
    const h = Math.round((img.height / img.width) * w);
    const ctx = createCanvas(w, h).getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    // A row has something on it when it isn't one even colour.
    const used: boolean[] = [];
    for (let y = 0; y < h; y++) {
      let min = 255;
      let max = 0;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const light = (px[i] + px[i + 1] + px[i + 2]) / 3;
        if (light < min) min = light;
        if (light > max) max = light;
      }
      used.push(max - min > 40);
    }
    let end = used.lastIndexOf(true);
    if (end < 0) return null;
    // A page number or footer line alone at the bottom does not count.
    if (end > h * 0.88) {
      let top = end;
      while (top > 0 && used.slice(Math.max(0, top - Math.round(h * 0.02)), top).includes(true)) top--;
      const before = used.lastIndexOf(true, top - 1);
      if (end - top < h * 0.05 && before >= 0 && top - before > h * 0.06) end = before;
    }
    return Math.min(1, (end + 1) / h);
  } catch (e) {
    console.warn("End of the page not found", e);
    return null;
  }
}

// Finds the visuals of the document, uploads them and appends markers to the page/slide
// text. Returns the number of visuals added. Failures never break the text extraction.
export async function attachVisuals(
  buffer: Buffer,
  doc: ExtractedDoc,
  preRendered?: Map<number, ImageAsset>
): Promise<number> {
  if (doc.fileType === "docx") return attachDocxVisuals(buffer, doc);
  if (doc.fileType !== "pdf" && doc.fileType !== "pptx") return 0;
  try {
    const items: { page: number; asset: ImageAsset }[] = [];
    const chartMarkers = new Map<number, string[]>();

    if (doc.fileType === "pdf") {
      const shots = preRendered ?? (await renderPdfPages(buffer));
      for (const [page, asset] of shots) items.push({ page, asset });
    } else {
      const visuals = await extractPptxVisuals(buffer);
      for (const [slide, v] of visuals) {
        for (const asset of v.images) items.push({ page: slide, asset });
        if (v.charts.length) {
          chartMarkers.set(
            slide,
            v.charts.map((t, k) => imageMarker(`chart-${slide}-${k}`, t))
          );
        }
      }
    }

    const limited = items.slice(0, MAX_IMAGES_PER_DOCUMENT);
    const urls = await uploadAll(limited.map((x) => x.asset));
    if (doc.fileType === "pdf") {
      for (let i = 0; i < limited.length; i++) {
        const end = urls[i] ? await pageEnd(limited[i].asset.data) : null;
        if (end !== null) urls[i] = `${urls[i]}#end=${Math.round(end * 100)}`;
      }
    }
    const markers = new Map<number, string[]>(chartMarkers);
    limited.forEach((item, i) => {
      if (!urls[i]) return;
      markers.set(item.page, [
        ...(markers.get(item.page) ?? []),
        imageMarker(urls[i]!),
      ]);
    });

    let added = 0;
    for (const [pageNumber, list] of markers) {
      let page = doc.pages.find((p) => p.pageNumber === pageNumber);
      if (!page) {
        // Page with no text (e.g. a picture-only page): keep it for its visuals.
        page = { pageNumber, text: "" };
        doc.pages.push(page);
      }
      // PDF page images go to the top of the page (they describe the whole page, so
      // the explanation starts with them); PPTX pictures and charts stay after the text.
      page.text = (
        doc.fileType === "pdf" ? [...list, page.text] : [page.text, ...list]
      )
        .filter(Boolean)
        .join("\n\n");
      added += list.length;
    }
    doc.pages.sort((a, b) => a.pageNumber - b.pageNumber);
    return added;
  } catch (e) {
    console.error("attachVisuals failed (continuing without visuals)", e);
    return 0;
  }
}
// ---------- Word (.docx): pictures and charts where they appear in the text ----------

const DOCX_TOKEN_RE = /\[\[DOCX:([^\]]+)\]\]/g;

// extractDocx leaves "[[DOCX:<relationship id>]]" where a picture or chart sits. Pictures
// are uploaded and become image markers; charts become text markers from their data;
// small images (icons), repeated images (logos) and unsupported formats are dropped.
async function attachDocxVisuals(buffer: Buffer, doc: ExtractedDoc): Promise<number> {
  const replacements = new Map<string, string>(); // rId → marker ("" = drop)
  try {
    const zip = await JSZip.loadAsync(buffer);
    const relsFile = zip.files["word/_rels/document.xml.rels"];
    const rels = new Map<string, { type: string; path: string }>();
    if (relsFile) {
      for (const r of (await relsFile.async("string")).matchAll(/<Relationship\b[^>]*>/g)) {
        const id = r[0].match(/Id="([^"]+)"/)?.[1];
        const type = r[0].match(/Type="([^"]+)"/)?.[1] ?? "";
        const target = r[0].match(/Target="([^"]+)"/)?.[1] ?? "";
        if (id) rels.set(id, { type, path: "word/" + target.replace(/^\.?\//, "") });
      }
    }
    const ids: string[] = [];
    const uses = new Map<string, number>();
    for (const page of doc.pages)
      for (const m of page.text.matchAll(DOCX_TOKEN_RE)) {
        if (!uses.has(m[1])) ids.push(m[1]);
        uses.set(m[1], (uses.get(m[1]) ?? 0) + 1);
      }

    const images: { id: string; asset: ImageAsset }[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      const rel = rels.get(id);
      const file = rel && zip.files[rel.path];
      if (!rel || !file) continue;
      if (rel.type.endsWith("/chart")) {
        const text = chartToText(await file.async("string"));
        if (text) replacements.set(id, imageMarker(`chart-docx-${id}`, text));
        continue;
      }
      if (!rel.type.endsWith("/image") || (uses.get(id) ?? 0) >= 3) continue; // logo in every header
      const mimeType = mimeFromName(rel.path);
      if (!mimeType) continue;
      const data = Buffer.from(await file.async("uint8array"));
      if (data.length < MIN_IMAGE_BYTES) continue;
      const size = imageSize(data);
      if (size && (size.w < MIN_IMAGE_SIDE || size.h < MIN_IMAGE_SIDE)) continue;
      const hash = createHash("sha1").update(data).digest("hex");
      if (seen.has(hash)) continue;
      seen.add(hash);
      images.push({ id, asset: { data, mimeType } });
    }
    const limited = images.slice(0, MAX_IMAGES_PER_DOCUMENT);
    const urls = await uploadAll(limited.map((x) => x.asset));
    limited.forEach((x, i) => {
      if (urls[i]) replacements.set(x.id, imageMarker(urls[i]!));
    });
  } catch (e) {
    console.error("attachDocxVisuals failed (continuing without visuals)", e);
  }
  // Always remove the tokens; unresolved ones are dropped.
  let added = 0;
  for (const page of doc.pages) {
    page.text = page.text
      .replace(DOCX_TOKEN_RE, (_all, id: string) => {
        const marker = replacements.get(id) ?? "";
        if (marker) added++;
        return marker;
      })
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  doc.pages = doc.pages.filter((p) => p.text);
  return added;
}
