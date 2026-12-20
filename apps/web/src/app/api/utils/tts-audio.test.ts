import { describe, expect, it } from "vitest";
import { pcmFromAnswer } from "./tts-audio";
import { joinPcm } from "./speech-slices";

const chunk = (id: string, body: Buffer) => {
  const head = Buffer.alloc(8);
  head.write(id, 0, "latin1");
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]);
};
const fmt = (rate = 24000) => {
  const b = Buffer.alloc(16);
  b.writeUInt16LE(1, 0);
  b.writeUInt16LE(1, 2);
  b.writeUInt32LE(rate, 4);
  b.writeUInt32LE(rate * 2, 8);
  b.writeUInt16LE(2, 12);
  b.writeUInt16LE(16, 14);
  return b;
};
const wav = (...chunks: Buffer[]) => {
  const body = Buffer.concat([Buffer.from("WAVE"), ...chunks]);
  return Buffer.concat([chunk("RIFF", body)]);
};
const tone = (n: number) => {
  const b = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(3000 * Math.sin(i / 5)), i * 2);
  return b;
};
const noise = Buffer.from(Array.from({ length: 9401 }, (_, i) => (i * 7919 + (i >> 3) * 31) % 256));

describe("pcmFromAnswer", () => {
  it("keeps headerless PCM as it is", () => {
    const pcm = tone(500);
    expect(pcmFromAnswer(pcm, 24000).equals(pcm)).toBe(true);
  });
  it("takes only the sound out of a WAV with metadata before and after it", () => {
    const pcm = tone(500);
    expect(pcmFromAnswer(wav(chunk("fmt ", fmt()), chunk("data", pcm), chunk("C2PA", noise)), 24000).equals(pcm)).toBe(true);
    expect(pcmFromAnswer(wav(chunk("LIST", noise), chunk("fmt ", fmt()), chunk("data", pcm)), 24000).equals(pcm)).toBe(true);
  });
  it("reads a streamed WAV with an unknown size up to the end", () => {
    const pcm = tone(500);
    const file = wav(chunk("fmt ", fmt()), chunk("data", pcm));
    file.writeUInt32LE(0xffffffff, 40);
    expect(pcmFromAnswer(file, 24000).equals(pcm)).toBe(true);
  });
  it("refuses a different format instead of playing it wrongly", () => {
    expect(() => pcmFromAnswer(wav(chunk("fmt ", fmt(48000)), chunk("data", tone(10))), 24000)).toThrow("48000 Hz");
    expect(() => pcmFromAnswer(wav(chunk("fmt ", fmt())), 24000)).toThrow("no sound");
  });
  it("leaves no noise where two slices meet", () => {
    const a = pcmFromAnswer(wav(chunk("fmt ", fmt()), chunk("data", tone(5000)), chunk("C2PA", noise)), 24000);
    const joined = joinPcm([a, a], 24000);
    let peak = 0;
    for (let i = 0; i < joined.length; i += 2) peak = Math.max(peak, Math.abs(joined.readInt16LE(i)));
    expect(peak).toBeLessThanOrEqual(3000);
  });
});
