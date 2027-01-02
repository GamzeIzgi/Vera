// Cutting a script into slices that are voiced at the same time, and joining the audio.
//
// One TTS call takes about 0.4 s per second of audio, so a part of 80 s used to take
// ~30 s before anything could play. Slices in parallel take as long as the longest one.

const SLICE_TARGET = 450; // characters; about 30 s of speech
const MAX_SLICES = 3; // calls at the same time for one part (Gemini's rate limit)
const MAX_SLICE_CHARS = 2500; // longest text for one TTS call

// Shortened words whose full stop does not end a sentence.
const ABBREVIATION =
  /(?:^|[\s(])(?:\p{L}|\p{L}\.\p{L}|Dr|Mr|Mrs|Ms|Prof|St|No|Nr|vs|etc|bzw|ca|vb|vd|örn|yy|Sr|Sra|Mme|Inc|Ltd|Co|\d+)\.$/iu;

// Positions where a new slice may start. Dialogue: only at a HOST_A:/HOST_B: line.
// Otherwise at a new line or sentence.
function cutPoints(text: string, dialogue: boolean): number[] {
  if (dialogue) return [...text.matchAll(/\n(?=HOST_[AB]:)/g)].map((m) => m.index + 1);
  const points: number[] = [];
  for (const m of text.matchAll(/\n+|[.!?…]["”“»')\]]*[ \t]+/g)) {
    const end = m.index + m[0].length;
    if (m[0].startsWith(".") && ABBREVIATION.test(text.slice(Math.max(0, m.index - 12), m.index + 1)))
      continue;
    points.push(end);
  }
  return points;
}

// About equal slices, in order. The text itself is never changed, only cut.
export function sliceScript(script: string, dialogue: boolean): string[] {
  const text = script.trim();
  const n = Math.max(
    Math.min(MAX_SLICES, Math.round(text.length / SLICE_TARGET)),
    Math.ceil(text.length / (MAX_SLICE_CHARS * 0.8))
  );
  if (n <= 1) return text ? [text] : [];
  const points = cutPoints(text, dialogue);
  const size = text.length / n;
  const slices: string[] = [];
  let start = 0;
  for (let k = 1; k < n; k++) {
    const goal = k * size;
    let best = -1;
    for (const p of points) {
      // No tiny slices: each is at least half of the planned size.
      if (p - start < size / 2 || text.length - p < size / 2) continue;
      if (best < 0 || Math.abs(p - goal) < Math.abs(best - goal)) best = p;
    }
    if (best < 0) continue;
    slices.push(text.slice(start, best).trim());
    start = best;
  }
  slices.push(text.slice(start).trim());
  return slices.filter(Boolean);
}

// Runs jobs with at most `limit` at a time; results keep their order.
export async function inParallel<T, R>(
  items: T[],
  limit: number,
  job: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (next < items.length && !failed) {
      const i = next++;
      try {
        out[i] = await job(items[i]);
      } catch (e) {
        failed = true; // don't start (and pay for) the remaining slices
        throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export const voiceSlices = <R>(items: string[], job: (s: string) => Promise<R>) =>
  inParallel(items, MAX_SLICES, job);

const QUIET = 330; // about 1% of full scale
const JOIN_PAUSE_S = 0.35; // a normal pause between two sentences
const KEEP_S = 0.04; // kept around the voice, so soft endings aren't clipped

// Joins 16-bit mono PCM. The silence each call leaves at its ends varies; at the joins
// it is replaced by one even pause. The very start and end stay as they are.
export function joinPcm(parts: Buffer[], sampleRate: number): Buffer {
  return joinSlices(parts, sampleRate).pcm;
}

/** Also tells where each slice starts and ends in the joined sound, in seconds. */
export function joinSlices(parts: Buffer[], sampleRate: number): { pcm: Buffer; places: { start: number; end: number }[] } {
  const seconds = (bytes: number) => bytes / 2 / sampleRate;
  if (parts.length <= 1) {
    const pcm = parts[0] ?? Buffer.alloc(0);
    return { pcm, places: parts.length ? [{ start: 0, end: seconds(pcm.length) }] : [] };
  }
  const places: { start: number; end: number }[] = [];
  let at = 0;
  const keep = Math.round(KEEP_S * sampleRate);
  const pause = Buffer.alloc(Math.round(JOIN_PAUSE_S * sampleRate) * 2);
  const out: Buffer[] = [];
  parts.forEach((pcm, k) => {
    const total = Math.floor(pcm.length / 2);
    const loud = (i: number) => Math.abs(pcm.readInt16LE(i * 2)) > QUIET;
    let from = 0;
    let to = total;
    if (k > 0) {
      while (from < total && !loud(from)) from++;
      from = from === total ? 0 : Math.max(0, from - keep);
    }
    if (k < parts.length - 1) {
      while (to > from && !loud(to - 1)) to--;
      to = to === from ? total : Math.min(total, to + keep);
    }
    if (k > 0) {
      out.push(pause);
      at += pause.length;
    }
    const piece = pcm.subarray(from * 2, to * 2);
    out.push(piece);
    places.push({ start: seconds(at), end: seconds(at + piece.length) });
    at += piece.length;
  });
  return { pcm: Buffer.concat(out), places };
}
