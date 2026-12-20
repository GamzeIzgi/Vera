import { describe, expect, it } from "vitest";
import { inParallel, joinPcm, sliceScript } from "./speech-slices";

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const sentence = "Employers expect digital roles to grow faster than clerical ones. ";

describe("sliceScript", () => {
  it("leaves a short text whole", () => {
    expect(sliceScript("Merhaba. Bu kısa bir metin.", false)).toHaveLength(1);
    expect(sliceScript("  ", false)).toEqual([]);
  });
  it("cuts a normal part into three even slices at sentence ends, losing nothing", () => {
    const text = sentence.repeat(20);
    const out = sliceScript(text, false);
    expect(out).toHaveLength(3);
    expect(squash(out.join(" "))).toBe(squash(text));
    for (const s of out) {
      expect(s.endsWith(".")).toBe(true);
      expect(s.length).toBeGreaterThan(300);
    }
  });
  it("does not cut after abbreviations, numbers with a full stop or decimals", () => {
    const text = "Am 3. Oktober sprach Dr. Weber z. B. mit Prof. Kaya über 2.5 Millionen Stellen und alle hörten zu. ".repeat(12);
    for (const s of sliceScript(text, false)) expect(s.startsWith("Am 3. Oktober")).toBe(true);
  });
  it("cuts dialogue only where a speaker's line starts", () => {
    const text = Array.from({ length: 16 }, (_, i) => `HOST_${i % 2 ? "B" : "A"}: ${sentence}${sentence}`.trim()).join("\n");
    const out = sliceScript(text, true);
    expect(out).toHaveLength(3);
    for (const s of out) expect(s).toMatch(/^HOST_[AB]:/);
    expect(out.join("\n")).toBe(text);
  });
  it("keeps every slice of a very long script within one TTS call", () => {
    const out = sliceScript(sentence.repeat(200), false);
    for (const s of out) expect(s.length).toBeLessThanOrEqual(2500);
  });
  it("leaves text without a place to cut in one piece", () => {
    expect(sliceScript("word ".repeat(300), false)).toHaveLength(1);
  });
});

describe("inParallel", () => {
  it("keeps the order and the limit", async () => {
    let now = 0;
    let most = 0;
    const out = await inParallel([30, 5, 20, 1, 10], 3, async (ms) => {
      most = Math.max(most, ++now);
      await new Promise((r) => setTimeout(r, ms));
      now--;
      return ms;
    });
    expect(out).toEqual([30, 5, 20, 1, 10]);
    expect(most).toBe(3);
  });
  it("fails when one slice fails", async () => {
    await expect(inParallel([1, 2], 2, async (n) => {
      if (n === 2) throw new Error("no audio");
      return n;
    })).rejects.toThrow("no audio");
  });
});

describe("joinPcm", () => {
  const rate = 1000;
  const pcm = (...runs: [number, number][]) => {
    const all = runs.flatMap(([v, n]) => Array(n).fill(v) as number[]);
    const b = Buffer.alloc(all.length * 2);
    all.forEach((v, i) => b.writeInt16LE(v, i * 2));
    return b;
  };
  it("puts one even pause at the join and keeps the outer ends", () => {
    const a = pcm([0, 100], [5000, 500], [0, 900]);
    const b = pcm([0, 700], [5000, 500], [0, 100]);
    // 100 + 500 + 40 kept, 350 pause, 40 kept + 500 + 100
    expect(joinPcm([a, b], rate).length / 2).toBe(1630);
  });
  it("returns a single slice unchanged", () => {
    const a = pcm([0, 10], [5000, 5]);
    expect(joinPcm([a], rate)).toBe(a);
  });
});
