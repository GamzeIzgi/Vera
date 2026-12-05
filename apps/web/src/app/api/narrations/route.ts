import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import {
  splitIntoParts,
  PART_MAX_CHARS,
  EXPLAIN_PART_MAX_CHARS,
  ensureDescribeImagesColumn,
} from "@/app/api/utils/narrate";
import { randomUUID } from "crypto";

export const maxDuration = 60;

// POST /api/narrations — create a narration AND all its pending segments
// (one per section; Abstract = one segment). Generation happens on demand
// from POST /api/narrations/[id]/generate.
// Body: { documentId, mode, style, length, language }
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { documentId, mode, style, length, language, describeImages } = body;
    // true/false from the mode screen; missing (older clients) = mode default
    const describe =
      typeof describeImages === "boolean" ? describeImages : null;
    if (!documentId || !["read", "explain", "abstract"].includes(mode)) {
      return Response.json(
        { error: "documentId ve mode gerekli" },
        { status: 400 }
      );
    }
    if (!["tr", "en"].includes(language || "tr")) {
      return Response.json({ error: "Geçersiz dil" }, { status: 400 });
    }

    // Verify document belongs to user and is ready
    const docs = await sql`
      SELECT id, status FROM documents WHERE id = ${documentId} AND "userId" = ${userId}
    `;
    if (docs.length === 0)
      return Response.json({ error: "Belge bulunamadı" }, { status: 404 });
    if (docs[0].status !== "ready") {
      return Response.json(
        { error: "Belge henüz hazır değil" },
        { status: 400 }
      );
    }

    const narrationId = randomUUID();
    await ensureDescribeImagesColumn();
    await sql`
      INSERT INTO narrations (id, "userId", "documentId", mode, style, length, language, status, describe_images)
      VALUES (${narrationId}, ${userId}, ${documentId}, ${mode}, ${
      style || null
    }, ${length || null},
              ${language || "tr"}, 'generating', ${describe})
    `;

    // Create pending segments. Read/Explain: each section is split into short parts
    // (~2–3 min of audio each) so every generate request stays fast. The part's source
    // text is kept in "script" until the audio is made. Abstract: one segment.
    const segments: { title: string; source: string | null }[] = [];
    if (mode === "abstract") {
      segments.push({ title: "Kısa özet", source: null });
    } else {
      const sections = (await sql`
        SELECT title, content FROM document_sections
        WHERE "documentId" = ${documentId} ORDER BY idx
      `) as unknown as { title: string; content: string }[];
      for (const sec of sections) {
        // Explain: smaller parts so the written script fits one TTS call
        // (podcast/"full" scripts can be longer than the source).
        const parts = splitIntoParts(
          sec.content || "",
          mode === "explain" ? EXPLAIN_PART_MAX_CHARS : PART_MAX_CHARS
        );
        parts.forEach((part, k) => {
          segments.push({
            title:
              parts.length > 1
                ? `${sec.title} (${k + 1}/${parts.length})`
                : sec.title,
            source: part,
          });
        });
      }
    }
    if (segments.length === 0) {
      await sql`UPDATE narrations SET status = 'error' WHERE id = ${narrationId}`;
      return Response.json(
        { error: "Belgede okunacak metin bulunamadı" },
        { status: 400 }
      );
    }
    for (let i = 0; i < segments.length; i++) {
      await sql`
        INSERT INTO narration_segments (id, "narrationId", "userId", idx, title, script, status)
        VALUES (${randomUUID()}, ${narrationId}, ${userId}, ${i}, ${
        segments[i].title
      },
                ${segments[i].source}, 'pending')
      `;
    }

    return Response.json({ id: narrationId });
  } catch (e) {
    console.error("POST /api/narrations error", e);
    return Response.json({ error: "Anlatım başlatılamadı" }, { status: 500 });
  }
}

// GET /api/narrations — list user's narrations
export async function GET() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await sql`
    SELECT n.id, n.mode, n.style, n.length, n.language, n.status, n.created_at,
      d.title AS document_title,
      (SELECT COUNT(*) FROM narration_segments s WHERE s."narrationId" = n.id AND s.status = 'ready') AS ready_count,
      (SELECT COUNT(*) FROM narration_segments s WHERE s."narrationId" = n.id) AS total_count
    FROM narrations n
    JOIN documents d ON d.id = n."documentId"
    WHERE n."userId" = ${userId}
    ORDER BY n.created_at DESC
  `;
  return Response.json({ narrations: rows });
}