import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import {
  extractDocument,
  splitPdfIntoSections,
  splitPptxIntoSections,
} from "@/app/api/utils/extract";
import { attachVisuals } from "@/app/api/utils/images";
import { randomUUID } from "crypto";
import { detectLanguage } from "@/app/api/utils/lang";
import {
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_MB,
} from "@/lib/uploads/document-limits";

// A clear Turkish explanation for common extraction failures.
function extractionMessage(e: unknown, fileType: string): string {
  const detail = e instanceof Error ? e.message : String(e);
  if (/password|encrypt/i.test(detail))
    return "This PDF is password-protected. Please upload an unprotected copy.";
  if (/invalid pdf|pdf structure|bad xref|unexpected end/i.test(detail))
    return "The PDF seems damaged or could not be opened. Save it again as PDF in another app and try again.";
  if (fileType === "pptx" && /zip|central directory|end of data|corrupt/i.test(detail))
    return "The PowerPoint file could not be opened. It may be damaged or in the old .ppt format; save it as .pptx and try again.";
  return `Could not extract the text of the document (${detail.slice(0, 160)}).`;
}

export const maxDuration = 300;

// POST /api/documents — create document from uploaded file URL, extract text, save sections.
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { fileUrl, title, fileType } = body as {
      fileUrl: string;
      title: string;
      fileType: "pdf" | "pptx";
    };
    if (!fileUrl || !fileType || (fileType !== "pdf" && fileType !== "pptx")) {
      return Response.json(
        { error: "fileUrl and fileType are required" },
        { status: 400 }
      );
    }

    const docId = randomUUID();

    // Fetch the file and extract text
    let buffer: Buffer;
    try {
      const res = await exportFetch(fileUrl);
      if (!res.ok) throw new Error(`File fetch failed (${res.status})`);
      const arr = await res.arrayBuffer();
      buffer = Buffer.from(arr);
    } catch (e) {
      console.error("File fetch error", e);
      return Response.json(
        { error: "The file was uploaded but the server could not open it. Please try again." },
        { status: 400 }
      );
    }
    if (buffer.length > MAX_DOCUMENT_BYTES) {
      return Response.json(
        { error: `The file is too large. The maximum is ${MAX_DOCUMENT_MB} MB.` },
        { status: 413 }
      );
    }

    let pageCount = 0;
    let sections: { title: string; content: string; wordCount: number }[] = [];
    let status: "processing" | "ready" | "error" = "processing";
    let errorMessage: string | null = null;

    try {
      const extracted = await extractDocument(buffer, fileType);
      // Visuals (PDF page images, PPTX pictures and charts) → markers in the text.
      // Described later, at the first narration that uses them.
      await attachVisuals(buffer, extracted);
      // Highest page/slide number (empty pages are skipped, but numbering is real).
      pageCount = extracted.pages.reduce((m, pg) => Math.max(m, pg.pageNumber), 0);
      const draft =
        fileType === "pdf"
          ? splitPdfIntoSections(extracted.pages)
          : splitPptxIntoSections(extracted.pages);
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
          "No readable text found in the document. Scanned (image-only) PDFs are not supported yet.";
    } catch (e) {
      console.error("Extraction error", e);
      status = "error";
      errorMessage = extractionMessage(e, fileType);
    }

    const detectedLanguage = sections.length
      ? detectLanguage(sections.map((sec) => sec.content).join("\n"))
      : null;

    await sql`
      INSERT INTO documents (id, "userId", title, file_type, file_url, page_count, status, error_message,
                             detected_language)
      VALUES (${docId}, ${userId}, ${
      title || "Document"
    }, ${fileType}, ${fileUrl}, ${pageCount}, ${status}, ${errorMessage}, ${detectedLanguage})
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
      title: title || "Document",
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
