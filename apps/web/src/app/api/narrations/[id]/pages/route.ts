import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import { servedFileUrl } from "@/app/api/utils/audio-url";
import { parsePageSpec } from "@/app/api/utils/pages";
import { listenPages } from "@/app/api/utils/part-pages";

// GET /api/narrations/[id]/pages — for each part, the document pages it goes through:
// { parts: [{ idx, pages: [{ page, image, from, fill }] }] }; from = 0–1 inside the part,
// image "" = that page has no picture (only the first 30 pages have one).
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const rows = await sql`
    SELECT n."documentId" AS document_id, n.mode, n.pages, d.file_type, d.page_count
    FROM narrations n JOIN documents d ON d.id = n."documentId"
    WHERE n.id = ${id} AND n."userId" = ${userId}
  `;
  if (rows.length === 0) return Response.json({ error: "Narration not found" }, { status: 404 });
  const n = rows[0];

  const [sections, segments] = (await Promise.all([
    sql`SELECT title, content FROM document_sections WHERE "documentId" = ${n.document_id} ORDER BY idx`,
    // to_jsonb: works before the "pages" column is added, too (it is then null).
    sql`SELECT idx, script, to_jsonb(s) ->> 'pages' AS pages
        FROM narration_segments s WHERE "narrationId" = ${id} ORDER BY idx`,
  ])) as unknown as [
    { title: string; content: string }[],
    { idx: number; script: string | null; pages: string | null }[],
  ];

  const parts = listenPages({
    sections,
    fileType: String(n.file_type),
    mode: n.mode,
    pageList: n.pages ? parsePageSpec(String(n.pages), Number(n.page_count) || 9999) : null,
    segments,
  });

  // Same as the audio: through the app's own address.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  const origin = host ? `${proto.split(",")[0]}://${host.split(",")[0]}` : new URL(request.url).origin;
  for (const part of parts)
    for (const p of part.pages) p.image = servedFileUrl(p.image, origin) ?? "";
  return Response.json({ parts });
}
