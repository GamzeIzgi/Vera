// When each place of a script is heard in its audio, worked out from the pauses.
//
// The voice service gives no times. Sharing the time out by letters was up to 7 s wrong on
// short pages: a one-word line takes as long as its pause, numbers are longer spoken than
// written. But the voice pauses where the text does, so the line and sentence ends of the
// text are matched, in order, to the silences in the sound.

const FRAME_S = 0.02;
const QUIET = 330; // about 1% of full scale
const MIN_SILENCE_S = 0.16;
const LEAD_S = 0.3; // a page turns a little before its first word

/** A piece of script and its place in the audio (the script is voiced in slices). */
export interface Slice {
  text: string;
  start: number; // seconds
  end: number;
}
/** [place in the script (characters), second at which it is heard] */
export type Heard = [number, number][];

type Silence = { from: number; to: number };

export function silencesIn(pcm: Buffer, sampleRate: number): Silence[] {
  const frame = Math.round(FRAME_S * sampleRate);
  const frames = Math.floor(pcm.length / 2 / frame);
  const out: Silence[] = [];
  let from = -1;
  for (let f = 0; f <= frames; f++) {
    let quiet = false;
    if (f < frames) {
      let sum = 0;
      for (let i = f * frame; i < (f + 1) * frame; i++) sum += pcm.readInt16LE(i * 2) ** 2;
      quiet = Math.sqrt(sum / frame) < QUIET;
    }
    if (quiet && from < 0) from = f;
    if (!quiet && from >= 0) {
      if ((f - from) * FRAME_S >= MIN_SILENCE_S) out.push({ from: from * FRAME_S, to: f * FRAME_S });
      from = -1;
    }
  }
  return out;
}

// About how long a text takes to say, in letters: a digit is a word.
const weight = (text: string) =>
  (text.match(/\p{L}/gu)?.length ?? 0) + 4 * (text.match(/\p{N}/gu)?.length ?? 0) + 0.3 * (text.match(/\s/g)?.length ?? 0);

// Places where the voice may pause: [position after it, cost if no pause is found there].
function breaksIn(text: string): { at: number; miss: number }[] {
  const out: { at: number; miss: number }[] = [];
  for (const m of text.matchAll(/\s*\n\s*|[.!?…:]["”“»')\]]*\s+|[,;–—]["”“»')\]]*\s+/g)) {
    const at = m.index + m[0].length;
    if (at >= text.length) continue;
    out.push({ at, miss: m[0].includes("\n") ? 4 : /^[.!?…:]/.test(m[0]) ? 2 : 0.3 });
  }
  return out;
}

const LOOK_BACK = 14;

function alignSlice(slice: Slice, all: Silence[]): Heard {
  const inside = all.filter((s) => s.to > slice.start && s.from < slice.end);
  const first = inside[0];
  const last = inside.at(-1);
  const voiceFrom = first && first.from <= slice.start + 0.05 ? first.to : slice.start;
  const voiceTo = last && last.to >= slice.end - 0.05 ? last.from : slice.end;
  const silences = inside.filter((s) => s.from >= voiceFrom && s.to <= voiceTo);
  const breaks = breaksIn(slice.text);
  const ends: Heard = [[0, voiceFrom], [slice.text.length, voiceTo]];
  if (!breaks.length || !silences.length) return ends;

  // Points: start, the breaks / silences, end. Costs are for getting from one pair to another.
  const textAt = [0];
  for (let i = 0; i < breaks.length; i++)
    textAt.push(textAt[i] + weight(slice.text.slice(breaks[i - 1]?.at ?? 0, breaks[i].at)));
  textAt.push(textAt[breaks.length] + weight(slice.text.slice(breaks.at(-1)!.at)));
  const soundAt = [0]; // seconds of voice before each silence
  for (let j = 0; j < silences.length; j++)
    soundAt.push(soundAt[j] + silences[j].from - (silences[j - 1]?.to ?? voiceFrom));
  soundAt.push(soundAt[silences.length] + voiceTo - silences.at(-1)!.to);
  const perLetter = soundAt.at(-1)! / Math.max(1, textAt.at(-1)!);

  const N = breaks.length + 2;
  const M = silences.length + 2;
  const best = Array.from({ length: N }, () => new Array<number>(M).fill(Infinity));
  const from = Array.from({ length: N }, () => new Array<[number, number]>(M));
  best[0][0] = 0;
  for (let i = 1; i < N; i++)
    for (let j = 1; j < M; j++) {
      if ((i === N - 1) !== (j === M - 1)) continue;
      let missed = 0;
      for (let a = i - 1; a >= 0 && i - a <= LOOK_BACK; a--) {
        let extra = 0;
        const expected = (textAt[i] - textAt[a]) * perLetter;
        for (let b = j - 1; b >= 0 && j - b <= LOOK_BACK; b--) {
          if (best[a][b] < Infinity) {
            const off = soundAt[j] - soundAt[b] - expected;
            const cost = best[a][b] + missed + extra + (off * off) / (0.05 + 0.12 * expected);
            if (cost < best[i][j]) {
              best[i][j] = cost;
              from[i][j] = [a, b];
            }
          }
          // A long silence belongs to a line or sentence end; a short one can be anywhere.
          if (b > 0) extra += 4 * Math.max(0, silences[b - 1].to - silences[b - 1].from - 0.15);
        }
        if (a > 0) missed += breaks[a - 1].miss;
      }
    }
  if (best[N - 1][M - 1] === Infinity) return ends;
  const out: Heard = [ends[1]];
  for (let [i, j] = from[N - 1][M - 1]; i > 0; [i, j] = from[i][j]) out.push([breaks[i - 1].at, silences[j - 1].to]);
  out.push(ends[0]);
  return out.reverse();
}

export function heardTimes(script: string, slices: Slice[], pcm: Buffer, sampleRate: number): Heard {
  const silences = silencesIn(pcm, sampleRate);
  const out: Heard = [];
  let pos = 0;
  for (const slice of slices) {
    const found = script.indexOf(slice.text, pos);
    const at = found < 0 ? pos : found;
    for (const [p, t] of alignSlice(slice, silences)) out.push([at + p, t]);
    pos = at + slice.text.length;
  }
  return out;
}

/** The share of the audio (0–1) at which a page that starts at this character turns up. */
export function turnAt(heard: Heard, position: number, duration: number): number {
  if (position <= 0 || !heard.length || duration <= 0) return 0;
  let i = heard.findIndex(([p]) => p >= position);
  if (i < 0) i = heard.length - 1;
  const [p1, t1] = heard[i];
  const [p0, t0] = heard[Math.max(0, i - 1)];
  const t = p1 <= p0 ? t1 : t0 + ((t1 - t0) * (Math.min(position, p1) - p0)) / (p1 - p0);
  return Math.min(1, Math.max(0, t - LEAD_S) / duration);
}
