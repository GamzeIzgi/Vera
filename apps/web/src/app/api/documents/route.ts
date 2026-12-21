import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import {
  extractDocument,
  splitPdfIntoSections,
  splitPptxIntoSections,
  DOC_FILE_TYPES,
  type DocFileType,
  type ExtractedDoc,
} from "@/app/api/utils/extract";
import { extractHtml, decodeText } from "@/app/api/utils/extract-flow";
import {
  attachVisuals,
  renderPdfPages,
  imageMarker,
  MAX_IMAGES_PER_DOCUMENT,
} from "@/app/api/utils/images";
import { ocrPageImage } from "@/app/api/utils/llm";
import { randomUUID } from "crypto";
import { detectLanguage } from "@/app/api/utils/lang";
import { removeFiles } from "@/app/api/utils/cleanup";
import { planStatus } from "@/app/api/utils/plan";
import {
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_MB,
} from "@/lib/uploads/document-limits";
import {
  fetchPublicUrl,
  readLimitedBytes,
  TooLargeError,
  BlockedUrlError,
} from "@/lib/public-fetch";

import { BUSY_MESSAGE, listenerMessage, warnOwnerIfNeeded } from "@/app/api/utils/ai-errors";

// A clear explanation for common extraction failures.
function extractionMessage(e: unknown, fileType: string): string {
  const detail = e instanceof Error ? e.message : String(e);
  if (/password|encrypt/i.test(detail))
    return "This PDF is password-protected. Please upload an unprotected copy.";
  if (/invalid pdf|pdf structure|bad xref|unexpected end/i.test(detail))
    return "The PDF seems damaged or could not be opened. Save it again as PDF in another app and try again.";
  if (fileType === "pptx" && /zip|central directory|end of data|corrupt/i.test(detail))
    return "The PowerPoint file could not be opened. It may be damaged or in the old .ppt format; save it as .pptx and try again.";
  if (fileType === "docx" && /zip|central directory|end of data|corrupt|not a Word/i.test(detail))
    return "The Word file could not be opened. It may be damaged or in the old .doc format; save it as .docx and try again.";
  if (listenerMessage(e) === BUSY_MESSAGE) return BUSY_MESSAGE;
  return `Could not extract the text of the document (${detail.slice(0, 160)}).`;
}

export const maxDuration = 300;

const UPLOAD_TYPES: DocFileType[] = ["pdf", "pptx", "docx", "txt", "md", "rtf"];
const OCR_PARALLEL = 5;
const OCR_MIN_WORDS = 25; // a PDF page with fewer words is read from its image
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

// Shared Google Docs / Slides links → their export download.
function googleExportUrl(url: URL): string | null {
  if (url.hostname !== "docs.google.com") return null;
  const m = url.pathname.match(/^\/(document|presentation)\/d\/([\w-]+)/);
  if (!m) return null;
  const format = m[1] === "document" ? "docx" : "pptx";
  return `https://docs.google.com/${m[1]}/d/${m[2]}/export?format=${format}`;
}

// What a downloaded link is, from its content type and address.
function typeOfDownload(contentType: string, url: URL): DocFileType | null {
  const ct = contentType.toLowerCase();
  const path = url.pathname.toLowerCase();
  if (ct.includes("application/pdf") || path.endsWith(".pdf")) return "pdf";
  if (ct.includes("presentationml") || path.endsWith(".pptx") || url.searchParams.get("format") === "pptx") return "pptx";
  if (ct.includes("wordprocessingml") || path.endsWith(".docx") || url.searchParams.get("format") === "docx") return "docx";
  if (ct.includes("text/html") || ct.includes("application/xhtml")) return "web";
  if (ct.includes("text/markdown") || path.endsWith(".md")) return "md";
  if (ct.includes("rtf") || path.endsWith(".rtf")) return "rtf";
  if (ct.includes("text/plain") || path.endsWith(".txt")) return "txt";
  return null;
}

class UserFacingError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// Downloads a link the user pasted (public addresses only, size-limited).
async function downloadLink(raw: string): Promise<{
  buffer: Buffer;
  fileType: DocFileType;
  url: URL;
  filename: string | null;
}> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new UserFacingError("Please enter a valid web address (starting with https://).");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new UserFacingError("Please enter a valid web address (starting with https://).");
  const exportUrl = googleExportUrl(url);
  const target = exportUrl ? new URL(exportUrl) : url;
  let res: Response;
  try {
    res = await fetchPublicUrl({
      url: target,
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; VeraReader/1.0; +https://heyvera.live)",
        accept: "text/html,application/xhtml+xml,application/pdf,*/*;q=0.8",
        "accept-language": "en,tr;q=0.9,*;q=0.5",
      },
      signal: AbortSignal.timeout(25000),
    });
  } catch (e) {
    if (e instanceof BlockedUrlError)
      throw new UserFacingError("This address cannot be opened.");
    throw new UserFacingError("The page could not be reached. Check the address and try again.");
  }
  if (res.status === 401 || res.status === 403)
    throw new UserFacingError(
      exportUrl
        ? "This Google file is not shared publicly. Set sharing to \"Anyone with the link\" and try again."
        : "This page needs a sign-in or blocks automatic reading, so Vera cannot open it."
    );
  if (res.status === 404) throw new UserFacingError("The page was not found (404). Check the address.");
  if (!res.ok) throw new UserFacingError(`The page could not be opened (error ${res.status}).`);
  const contentType = res.headers.get("content-type") || "";
  const fileType = typeOfDownload(contentType, target);
  if (!fileType)
    throw new UserFacingError("This link is not a web page or a supported document (PDF, Word, PowerPoint, text).");
  let buffer: Buffer;
  try {
    buffer = await readLimitedBytes({ body: res.body, maxBytes: MAX_DOCUMENT_BYTES });
  } catch (e) {
    if (e instanceof TooLargeError)
      throw new UserFacingError(`The file is too large. The maximum is ${MAX_DOCUMENT_MB} MB.`, 413);
    throw e;
  }
  const disposition = res.headers.get("content-disposition") || "";
  const filename =
    decodeURIComponent(disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1] ?? "") ||
    disposition.match(/filename="([^"]+)"/i)?.[1] ||
    null;
  return { buffer, fileType, url, filename };
}

// Scanned PDFs: pages without a text layer are read from their image (first 30 pages).
// Returns the page images so the visuals step can reuse them.
async function ocrScannedPages(buffer: Buffer, doc: ExtractedDoc, maxPages: number) {
  const total = Math.max(doc.totalPages ?? 0, ...doc.pages.map((p) => p.pageNumber), 0);
  if (total === 0) return undefined;
  const textWords = doc.pages.reduce((n, p) => n + words(p.text), 0);
  // Mostly-text PDFs: nothing to do (picture pages are described as visuals).
  if (total > 0 && textWords / total >= 40) return undefined;
  const shots = await renderPdfPages(buffer);
  const todo = [...shots.keys()].slice(0, maxPages).filter((n) => {
    const page = doc.pages.find((p) => p.pageNumber === n);
    return !page || words(page.text) < OCR_MIN_WORDS;
  });
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const n = todo[next++];
      try {
        const text = await ocrPageImage(shots.get(n)!);
        if (!text) continue;
        const page = doc.pages.find((p) => p.pageNumber === n);
        if (page) page.text = text;
        else doc.pages.push({ pageNumber: n, text });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/\b(429|401|403)\b|API key|_API_KEY/.test(msg)) throw e;
        console.warn("OCR failed for page", n, msg);
      }
    }
  };
  await Promise.all(Array.from({ length: OCR_PARALLEL }, worker));
  doc.pages.sort((a, b) => a.pageNumber - b.pageNumber);
  return shots;
}

const MAX_PHOTOS = 30;
const PHOTO_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

// A document from photos of printed pages (v1.2): each photo is read with OCR and
// becomes a page. The photo stays as the page image (not described aloud, but Explain
// looks at it for headings and layout, and it is deleted with the document).
async function createFromPhotos(userId: string, urls: string[], rawTitle: string) {
  const pages: { pageNumber: number; text: string }[] = [];
  let failed = 0;
  let errors = 0; // photos that could not be processed at all (not: no text on them)
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      const url = urls[i];
      try {
        const res = await exportFetch(url);
        if (!res.ok) throw new Error(`Photo fetch failed (${res.status})`);
        const data = Buffer.from(await res.arrayBuffer());
        if (data.length > MAX_DOCUMENT_BYTES) throw new Error("Photo too large");
        const ext = url.split(/[?#]/)[0].split(".").pop()?.toLowerCase() ?? "";
        const mimeType =
          PHOTO_TYPES[ext] ??
          (res.headers.get("content-type") || "image/jpeg").split(";")[0];
        const text = await ocrPageImage({ data, mimeType });
        pages.push({
          pageNumber: i + 1,
          text: `${imageMarker(url, "SKIP")}\n\n${text}`.trim(),
        });
        if (!text) failed++;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/\b(429|401|403)\b|API key|_API_KEY/.test(msg)) throw e;
        console.warn("Photo OCR failed", i + 1, msg);
        failed++;
        errors++;
        pages.push({ pageNumber: i + 1, text: imageMarker(url, "SKIP") });
      }
    }
  };
  await Promise.all(Array.from({ length: OCR_PARALLEL }, worker));
  pages.sort((a, b) => a.pageNumber - b.pageNumber);

  const withText = pages.filter((p) => words(p.text.replace(/\[\[IMG:[^\]]*\]\]/g, "")) > 0);
  const draft = withText.length ? splitPdfIntoSections(pages) : [];
  const sections = draft.map((d) => ({
    ...d,
    title: d.title.replace(/\u0000/g, ""),
    content: d.content.replace(/\u0000/g, ""),
  }));
  const status = sections.length ? "ready" : "error";
  const errorMessage = sections.length
    ? null
    : errors === urls.length
    ? "The photos could not be read right now. Please try again in a moment."
    : "No text could be read from the photos. Take the photo straight on, in good light, with the whole page in view.";
  // Nothing usable: don't keep the uploaded photos.
  if (!sections.length) await removeFiles(urls);
  const docId = randomUUID();
  const detectedLanguage = sections.length
    ? detectLanguage(sections.map((sec) => sec.content).join("\n"))
    : null;
  const title =
    (rawTitle ||
      (sections[0]?.title && !/^Section \d+$/.test(sections[0].title) ? sections[0].title : "") ||
      `Photos ${new Date().toISOString().slice(0, 10)}`).slice(0, 200);

  await sql`
    INSERT INTO documents (id, "userId", title, file_type, file_url, page_count, status, error_message,
                           detected_language)
    VALUES (${docId}, ${userId}, ${title}, 'images', ${urls[0]}, ${urls.length}, ${status},
            ${errorMessage}, ${detectedLanguage})
  `;
  for (let i = 0; i < sections.length; i++) {
    await sql`
      INSERT INTO document_sections (id, "documentId", "userId", idx, title, content, word_count)
      VALUES (${randomUUID()}, ${docId}, ${userId}, ${i}, ${sections[i].title},
              ${sections[i].content}, ${sections[i].wordCount})
    `;
  }
  return Response.json({
    id: docId,
    title,
    language: detectedLanguage,
    fileType: "images",
    pageCount: urls.length,
    status,
    sectionCount: sections.length,
    unreadPhotos: failed,
    error: errorMessage,
  });
}

// POST /api/documents — create a document from an uploaded file ({ fileUrl, fileType, title })
// or from a link ({ url }: web page, PDF/Word/PowerPoint link, Google Docs/Slides share link).
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = (await request.json()) as {
      fileUrl?: string;
      title?: string;
      fileType?: string;
      url?: string;
      fileUrls?: string[];
    };

    let buffer: Buffer;
    let fileType: DocFileType;
    let fileUrl: string;
    let title = (body.title || "").trim();

    if (body.fileType === "images") {
      // Photos of pages: read later by OCR, one page per photo (in the order given).
      const all = (body.fileUrls ?? []).filter((u) => typeof u === "string");
      if (all.length === 0)
        return Response.json({ error: "fileUrls are required" }, { status: 400 });
      // Plan: how many pages may be read by OCR per document (Free: 5, trial: 30).
      const maxPhotos = Math.min(MAX_PHOTOS, (await planStatus(userId)).ocrPages);
      const urls = all.slice(0, maxPhotos);
      if (all.length > maxPhotos) await removeFiles(all.slice(maxPhotos));
      return await createFromPhotos(userId, urls, title);
    }

    if (body.url) {
      // A link
      try {
        const got = await downloadLink(body.url);
        buffer = got.buffer;
        fileType = got.fileType;
        fileUrl = got.url.toString();
        if (!title && got.filename) title = got.filename.replace(/\.[^.]+$/, "");
      } catch (e) {
        if (e instanceof UserFacingError)
          return Response.json({ error: e.message }, { status: e.status });
        throw e;
      }
    } else {
      // An uploaded file
      const ft = body.fileType as DocFileType;
      if (!body.fileUrl || !UPLOAD_TYPES.includes(ft)) {
        return Response.json({ error: "fileUrl and fileType are required" }, { status: 400 });
      }
      fileType = ft;
      fileUrl = body.fileUrl;
      try {
        const res = await exportFetch(fileUrl);
        if (!res.ok) throw new Error(`File fetch failed (${res.status})`);
        buffer = Buffer.from(await res.arrayBuffer());
      } catch (e) {
        console.error("File fetch error", e);
        return Response.json(
          { error: "The file was uploaded but the server could not open it. Please try again." },
          { status: 400 }
        );
      }
    }
    if (!DOC_FILE_TYPES.includes(fileType)) {
      return Response.json({ error: "Unsupported file type" }, { status: 400 });
    }
    if (buffer.length > MAX_DOCUMENT_BYTES) {
      return Response.json(
        { error: `The file is too large. The maximum is ${MAX_DOCUMENT_MB} MB.` },
        { status: 413 }
      );
    }

    const docId = randomUUID();
    let pageCount = 0;
    let sections: { title: string; content: string; wordCount: number }[] = [];
    let status: "processing" | "ready" | "error" = "processing";
    let errorMessage: string | null = null;

    try {
      let extracted: ExtractedDoc;
      if (fileType === "web") {
        const page = await extractHtml(decodeText(buffer), fileUrl);
        extracted = page.doc;
        if (!title) title = page.title;
      } else if (fileType === "images") {
        throw new Error("Photos are added with fileType \"images\" and fileUrls");
      } else {
        extracted = await extractDocument(buffer, fileType);
      }
      // Scanned PDFs: read the text from the page images.
      const shots =
        fileType === "pdf"
          ? await ocrScannedPages(buffer, extracted, (await planStatus(userId)).ocrPages)
          : undefined;
      // Visuals (PDF page images, PPTX/Word pictures and charts) → markers in the text.
      // Described later, at the first narration that uses them.
      await attachVisuals(buffer, extracted, shots);
      // Highest page/slide/part number (empty pages are skipped, but numbering is real).
      pageCount = extracted.pages.reduce((m, pg) => Math.max(m, pg.pageNumber), 0);
      const draft =
        fileType === "pptx"
          ? splitPptxIntoSections(extracted.pages)
          : splitPdfIntoSections(extracted.pages);
      // Postgres text can't hold NUL (\u0000) characters, which some PDFs'
      // extracted text contains; saving them fails with "invalid byte sequence".
      const clean = (t: string) => t.replace(/\u0000/g, "");
      sections = draft.map((d) => ({
        ...d,
        title: clean(d.title),
        content: clean(d.content),
      }));
      status = sections.length > 0 ? "ready" : "error";
      if (sections.length === 0)
        errorMessage =
          fileType === "web"
            ? "No article text found on this page."
            : fileType === "pdf"
            ? `No readable text found in the document (scanned PDFs are read up to ${MAX_IMAGES_PER_DOCUMENT} pages).`
            : "No readable text found in the document.";
    } catch (e) {
      console.error("Extraction error", e);
      status = "error";
      await warnOwnerIfNeeded(e);
      errorMessage = extractionMessage(e, fileType);
    }

    const detectedLanguage = sections.length
      ? detectLanguage(sections.map((sec) => sec.content).join("\n"))
      : null;
    title = (title || "Document").slice(0, 200);

    await sql`
      INSERT INTO documents (id, "userId", title, file_type, file_url, page_count, status, error_message,
                             detected_language)
      VALUES (${docId}, ${userId}, ${title}, ${fileType}, ${fileUrl}, ${pageCount}, ${status},
              ${errorMessage}, ${detectedLanguage})
    `;

    for (let i = 0; i < sections.length; i++) {
      await sql`
        INSERT INTO document_sections (id, "documentId", "userId", idx, title, content, word_count)
        VALUES (${randomUUID()}, ${docId}, ${userId}, ${i}, ${
        sections[i].title
      }, ${sections[i].content}, ${sections[i].wordCount})
      `;
    }

    return Response.json({
      id: docId,
      title,
      language: detectedLanguage,
      fileType,
      pageCount,
      status,
      sectionCount: sections.length,
      error: errorMessage,
    });
  } catch (e) {
    console.error("POST /api/documents error", e);
    return Response.json({ error: "Could not save the document (server error). Please try again." }, { status: 500 });
  }
}

// GET /api/documents — list user's documents
export async function GET() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const docs = await sql`
    SELECT d.id, d.title, d.file_type, d.page_count, d.status, d.error_message, d.created_at,
      (SELECT COUNT(*) FROM document_sections s WHERE s."documentId" = d.id) AS section_count
    FROM documents d
    WHERE d."userId" = ${userId}
    ORDER BY d.created_at DESC
  `;
  return Response.json({ documents: docs });
}
import { exportFetch as exportFetch } from "../../../lib/export-server-fetch";
