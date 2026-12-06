import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import { documentLanguage } from "@/app/api/utils/doc-language";

// GET /api/documents/[id] — document detail with its sections
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const docs = await sql`
    SELECT id, title, file_type, page_count, status, error_message, created_at
    FROM documents WHERE id = ${id} AND "userId" = ${userId}
  `;
  if (docs.length === 0)
    return Response.json({ error: "Document not found" }, { status: 404 });

  const sections = await sql`
    SELECT id, idx, title, word_count FROM document_sections
    WHERE "documentId" = ${id} ORDER BY idx
  `;

  // Number of visuals in the document (markers "[[IMG:" in the section texts)
  const counts = await sql`
    SELECT COALESCE(SUM((LENGTH(content) - LENGTH(REPLACE(content, '[[IMG:', ''))) / 6), 0)::int
      AS image_count,
      BOOL_OR(content LIKE '%[[P:%') AS has_page_markers
    FROM document_sections WHERE "documentId" = ${id}
  `;

  const language =
    docs[0].status === "ready" ? await documentLanguage(id) : null;

  // Word, text and web documents have numbered parts instead of pages: list each part's
  // first line so the user can pick parts by name.
  let parts: { n: number; title: string }[] | undefined;
  if (!["pdf", "pptx"].includes(String(docs[0].file_type))) {
    const rows = (await sql`
      SELECT content FROM document_sections WHERE "documentId" = ${id} ORDER BY idx
    `) as unknown as { content: string }[];
    parts = [];
    let current = 0;
    for (const row of rows) {
      for (const line of row.content.split("\n")) {
        const m = line.trim().match(/^\[\[P:(\d+)\]\]$/);
        if (m) {
          current = Number(m[1]);
          continue;
        }
        const t = line.replace(/\[\[IMG:[^\]]*\]\]/g, "").trim();
        if (current && t && !parts.some((p) => p.n === current)) {
          parts.push({ n: current, title: t.length > 90 ? `${t.slice(0, 87)}…` : t });
        }
      }
    }
  }

  return Response.json({
    document: {
      ...docs[0],
      language,
      parts,
      image_count: counts[0]?.image_count ?? 0,
      // Page selection is possible for documents uploaded since v0.6 (page markers).
      page_selectable: counts[0]?.has_page_markers === true,
    },
    sections,
  });
}
// DELETE /api/documents/[id] — delete a document with its sections, narrations,
// segments and listening progress
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const owned =
    await sql`SELECT id FROM documents WHERE id = ${id} AND "userId" = ${userId}`;
  if (owned.length === 0)
    return Response.json({ error: "Document not found" }, { status: 404 });

  await sql`
    DELETE FROM playback_progress
    WHERE "narrationId" IN (SELECT id FROM narrations WHERE "documentId" = ${id})
  `;
  await sql`
    DELETE FROM narration_segments
    WHERE "narrationId" IN (SELECT id FROM narrations WHERE "documentId" = ${id})
  `;
  await sql`DELETE FROM narrations WHERE "documentId" = ${id}`;
  await sql`DELETE FROM document_sections WHERE "documentId" = ${id}`;
  await sql`DELETE FROM documents WHERE id = ${id}`;
  return Response.json({ ok: true });
}