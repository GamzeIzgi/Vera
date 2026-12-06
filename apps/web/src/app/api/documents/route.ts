import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import {
  extractDocument,
  splitPdfIntoSections,
  splitPptxIntoSections,
} from "@/app/api/utils/extract";
import { attachVisuals } from "@/app/api/utils/images";
import { randomUUID } from "crypto";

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
        { error: "fileUrl ve fileType gerekli" },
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
      return Response.json({ error: "Dosya indirilemedi" }, { status: 400 });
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
        errorMessage = "Belgede okunabilir metin bulunamadı";
    } catch (e) {
      console.error("Extraction error", e);
      status = "error";
      // Show the real cause on the document card (helps when testing on a phone).
      const detail = e instanceof Error ? e.message : String(e);
      errorMessage = `Metin çıkarma sırasında hata oluştu: ${detail.slice(
        0,
        200
      )}`;
    }

    await sql`
      INSERT INTO documents (id, "userId", title, file_type, file_url, page_count, status, error_message)
      VALUES (${docId}, ${userId}, ${
      title || "Belge"
    }, ${fileType}, ${fileUrl}, ${pageCount}, ${status}, ${errorMessage})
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
      title: title || "Belge",
      fileType,
      pageCount,
      status,
      sectionCount: sections.length,
      error: errorMessage,
    });
  } catch (e) {
    console.error("POST /api/documents error", e);
    return Response.json({ error: "Belge kaydedilemedi" }, { status: 500 });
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
