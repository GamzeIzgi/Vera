import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import { narrationFileUrls, removeFiles } from "@/app/api/utils/cleanup";
import { servedFileUrl } from "@/app/api/utils/audio-url";

// GET /api/narrations/[id] — narration with its segments (polled by the player)
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const narrations = await sql`
    SELECT n.id, n."documentId", n.mode, n.style, n.length, n.language, n.status, n.created_at,
      d.title AS document_title
    FROM narrations n LEFT JOIN documents d ON d.id = n."documentId"
    WHERE n.id = ${id} AND n."userId" = ${userId}
  `;
  if (narrations.length === 0)
    return Response.json({ error: "Narration not found" }, { status: 404 });

  const segments = await sql`
    SELECT id, idx, title, audio_url, duration, status
    FROM narration_segments WHERE "narrationId" = ${id} ORDER BY idx
  `;

  const progress = await sql`
    SELECT segment_idx, position_seconds FROM playback_progress
    WHERE "narrationId" = ${id} AND "userId" = ${userId}
  `;

  // Files are played through the app's own address (r2.dev is blocked on some networks).
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  const origin = host ? `${proto.split(",")[0]}://${host.split(",")[0]}` : new URL(request.url).origin;
  for (const s of segments) s.audio_url = servedFileUrl(s.audio_url, origin);

  return Response.json({
    narration: narrations[0],
    segments,
    progress: progress[0] || null,
  });
}
// DELETE /api/narrations/[id] — delete a narration with its segments and progress
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const owned =
    await sql`SELECT id FROM narrations WHERE id = ${id} AND "userId" = ${userId}`;
  if (owned.length === 0)
    return Response.json({ error: "Narration not found" }, { status: 404 });

  const urls = await narrationFileUrls(id);
  await sql`DELETE FROM playback_progress WHERE "narrationId" = ${id}`;
  await sql`DELETE FROM narration_segments WHERE "narrationId" = ${id}`;
  await sql`DELETE FROM narrations WHERE id = ${id}`;
  await removeFiles(urls); // audio files
  return Response.json({ ok: true });
}