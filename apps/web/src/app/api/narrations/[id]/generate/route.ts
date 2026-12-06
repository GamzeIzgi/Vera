import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import { generateSegment } from "@/app/api/utils/narrate";

export const maxDuration = 300;

// POST /api/narrations/[id]/generate — generate one segment on demand.
// Body: { idx }. Atomically claims the segment (pending/error -> generating),
// then runs LLM script -> TTS -> upload -> save.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  try {
    const body = await request.json();
    const idx = Number(body?.idx);
    if (!Number.isInteger(idx) || idx < 0) {
      return Response.json(
        { error: "A valid idx is required" },
        { status: 400 }
      );
    }

    // Check the narration belongs to the user
    const narrations = await sql`
      SELECT id, status FROM narrations WHERE id = ${id} AND "userId" = ${userId}
    `;
    if (narrations.length === 0) {
      return Response.json({ error: "Narration not found" }, { status: 404 });
    }

    // force: re-try a segment stuck in "generating" (an earlier request was cut off)
    const force = body?.force === true;
    const { result, error } = await generateSegment(id, idx, force);

    // Return the current segment status either way
    const segments = await sql`
      SELECT status FROM narration_segments WHERE "narrationId" = ${id} AND idx = ${idx}
    `;
    return Response.json({
      result,
      status: segments[0]?.status || null,
      error: error || null,
    });
  } catch (e) {
    console.error("POST /api/narrations/[id]/generate error", e);
    return Response.json({ error: "This part could not be prepared" }, { status: 500 });
  }
}