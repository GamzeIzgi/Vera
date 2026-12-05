// Encodes raw PCM (16-bit, little-endian) to MP3 for narration audio.
// MP3 at 48 kbps is about 8x smaller than the WAV Gemini TTS produces
// (~0.36 MB per minute instead of ~2.9 MB), which keeps stored audio small.
import { Mp3Encoder } from "@breezystack/lamejs";

export const MP3_BITRATE_KBPS = 48;
const FRAME = 1152;

export function pcmToMp3(
  pcm: Buffer,
  sampleRate: number,
  kbps = MP3_BITRATE_KBPS
): Buffer {
  const samples = new Int16Array(
    pcm.buffer,
    pcm.byteOffset,
    Math.floor(pcm.length / 2)
  );
  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const parts: Uint8Array[] = [];
  for (let i = 0; i < samples.length; i += FRAME) {
    const out = encoder.encodeBuffer(samples.subarray(i, i + FRAME));
    if (out.length > 0) parts.push(out);
  }
  const end = encoder.flush();
  if (end.length > 0) parts.push(end);
  return Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.length)));
}
