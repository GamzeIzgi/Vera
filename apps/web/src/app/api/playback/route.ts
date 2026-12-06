import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import { randomUUID } from "crypto";

// POST /api/playback — save playback progress (upsert, one row per user + narration)
// Body: { narrationId, segmentIdx, positionSeconds }
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { narrationId, segmentIdx, positionSeconds } = body;
    if (
      !narrationId ||
      typeof segmentIdx !== "number" ||
      typeof positionSeconds !== "number"
    ) {
      return Response.json(
        { error: "narrationId, segmentIdx and positionSeconds are required" },
        { status: 400 }
      );
    }

    const existing = await sql`
      SELECT id FROM playback_progress WHERE "userId" = ${userId} AND "narrationId" = ${narrationId}
    `;
    if (existing.length > 0) {
      await sql`
        UPDATE playback_progress
        SET segment_idx = ${segmentIdx}, position_seconds = ${positionSeconds}, updated_at = NOW()
        WHERE id = ${existing[0].id}
      `;
    } else {
      await sql`
        INSERT INTO playback_progress (id, "userId", "narrationId", segment_idx, position_seconds)
        VALUES (${randomUUID()}, ${userId}, ${narrationId}, ${segmentIdx}, ${positionSeconds})
      `;
    }
    return Response.json({ ok: true });
  } catch (e) {
    console.error("POST /api/playback error", e);
    return Response.json({ error: "Could not save progress" }, { status: 500 });
  }
}