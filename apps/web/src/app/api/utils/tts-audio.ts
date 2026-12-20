// The samples inside a Gemini TTS answer.
//
// Up to 3.1 the answer was headerless PCM. Gemini 3.8 answers with a whole WAV file: a
// 44-byte header, the sound, and a block of metadata (C2PA) after it. Played as samples,
// the header is a click and the metadata about 0.2 s of loud noise at the end of every
// clip. Only the "data" chunk is sound.

export function pcmFromAnswer(audio: Buffer, sampleRate: number): Buffer {
  const isWav =
    audio.length >= 12 &&
    audio.toString("latin1", 0, 4) === "RIFF" &&
    audio.toString("latin1", 8, 12) === "WAVE";
  if (!isWav) return even(audio);

  let pos = 12;
  while (pos + 8 <= audio.length) {
    const id = audio.toString("latin1", pos, pos + 4);
    const size = audio.readUInt32LE(pos + 4);
    const start = pos + 8;
    if (id === "fmt " && start + 16 <= audio.length) {
      const channels = audio.readUInt16LE(start + 2);
      const rate = audio.readUInt32LE(start + 4);
      const bits = audio.readUInt16LE(start + 14);
      if (channels !== 1 || rate !== sampleRate || bits !== 16)
        throw new Error(`Unexpected TTS audio: ${rate} Hz, ${channels} channel(s), ${bits} bit`);
    }
    // A size past the end of the file (streamed WAV) means: up to the end.
    if (id === "data") return even(audio.subarray(start, Math.min(start + size, audio.length)));
    pos = start + size + (size % 2); // chunks are padded to an even length
  }
  throw new Error("TTS audio has no sound in it");
}

const even = (b: Buffer) => (b.length % 2 ? b.subarray(0, b.length - 1) : b);
