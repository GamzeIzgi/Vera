// How many parts of one listen are voiced at the same time.
//
// "Prepare every part" can ask for all of them at once (a phone once sent 28 requests in
// the same second = 80 calls to Gemini, which refused most: "429"). The limit is kept
// here, so it holds for every version of the app.

import sql from "./sql";
import { sleep } from "./llm";

export const PARTS_AT_ONCE = 3;
const WAIT_MS = 45_000; // the phone itself gives up after about 60 s
const LOOK_EVERY_MS = 2_500;

export type Claimed = { id: string; title: string; script: string | null };

// Claims the part if fewer than PARTS_AT_ONCE others are in work. The lock makes the
// requests for one listen count one after the other; it ends with the transaction.
async function tryClaim(narrationId: string, idx: number, force: boolean, most: number) {
  const [, claimed, counts] = await sql.transaction(
    (tx) => [
      tx`SELECT pg_advisory_xact_lock(hashtext(${narrationId}))`,
      tx`
        UPDATE narration_segments SET status = 'generating'
        WHERE "narrationId" = ${narrationId} AND idx = ${idx}
          AND (status IN ('pending', 'error') OR (${force} AND status = 'generating'))
          AND (SELECT COUNT(*) FROM narration_segments o
               WHERE o."narrationId" = ${narrationId} AND o.status = 'generating' AND o.idx <> ${idx}) < ${most}
        RETURNING id, title, script
      `,
      tx`
        SELECT COUNT(*) FILTER (WHERE status IN ('ready', 'error'))::int AS done,
               COUNT(*) FILTER (WHERE idx = ${idx} AND status IN ('pending', 'error'))::int AS waiting
        FROM narration_segments WHERE "narrationId" = ${narrationId}
      `,
    ],
    { isolationLevel: "ReadCommitted" }
  );
  return {
    claimed: (claimed[0] as Claimed | undefined) ?? null,
    done: Number(counts[0]?.done ?? 0),
    waiting: Number(counts[0]?.waiting ?? 0) > 0,
  };
}

/** The claimed part, or null when another request has it or its turn hasn't come yet. */
export async function claimPart(
  narrationId: string,
  idx: number,
  force = false,
  waitMs = WAIT_MS
): Promise<Claimed | null> {
  const no = Number.MAX_SAFE_INTEGER;
  // force = the listener pressed "Try again": no waiting.
  const first = await tryClaim(narrationId, idx, force, force ? no : PARTS_AT_ONCE);
  if (first.claimed) return first.claimed;
  if (!first.waiting) return null;
  const until = Date.now() + waitMs;
  let last = first;
  while (Date.now() < until) {
    await sleep(LOOK_EVERY_MS + Math.random() * 1000);
    last = await tryClaim(narrationId, idx, false, PARTS_AT_ONCE);
    if (last.claimed) return last.claimed;
    if (!last.waiting) return null;
  }
  // Not one part finished in all this time: they wait for Google's minute limit (tts.ts,
  // up to 100 s), or were cut off and will never finish. A few more may start, so a listen
  // can't get stuck, but never all of them at once.
  if (last.done === first.done)
    return (await tryClaim(narrationId, idx, false, PARTS_AT_ONCE * 2)).claimed;
  return null; // still "pending": the player asks again
}
