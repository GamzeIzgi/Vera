import { describe, expect, it, vi } from "vitest";
vi.mock("./sql", () => ({ default: () => [] }));
import { heardTimes, turnAt } from "./heard";
import { heardPages, listenPages, pageStarts, startsFromShares } from "./part-pages";
import { cleanForSpeech } from "./narrate";
import { renderImages, withoutChartLabels } from "./images";
import { stripPageMarkers } from "./pages";

const RATE = 24000;
// A "voice": [seconds of sound, seconds of silence after it], …
function sound(parts: [number, number][]): Buffer {
  const out: Buffer[] = [];
  for (const [voice, silence] of parts) {
    const b = Buffer.alloc(Math.round((voice + silence) * RATE) * 2);
    for (let i = 0; i < voice * RATE; i++) b.writeInt16LE(i % 2 ? 6000 : -6000, i * 2);
    out.push(b);
  }
  return Buffer.concat(out);
}

const chart = 'A bar chart titled "Minutes this week" from Monday to Friday. It rises on Friday.';
const source = [
  "[[P:1]]", "[[IMG:https://x/1.png|SKIP]]", "One.", "Two.",
  "[[P:2]]", `[[IMG:https://x/2.png|${chart}]]`, "Minutes this week", "Mon", "Fri", "See Friday?",
  "[[P:3]]", "[[IMG:https://x/3.png|SKIP]]", "Take me with you.",
].join("\n\n");
const speak = (t: string) => cleanForSpeech(renderImages(stripPageMarkers(t), "speak", "en"), "en");

describe("pages by the sound", () => {
  it("leaves out chart labels that the description has said, and only those", () => {
    expect(speak(withoutChartLabels(source))).toBe(`One.\n\nTwo.\n\nImage: ${chart}\n\nSee Friday?\n\nTake me with you.`);
    const list = "[[P:1]]\n[[IMG:https://x/1.png|A kitchen table.]]\nMilk\nEggs\nBread";
    expect(withoutChartLabels(list)).toBe(list);
    const plain = "[[P:1]]\n[[IMG:https://x/1.png|SKIP]]\nMon\nTue\nWed";
    expect(withoutChartLabels(plain)).toBe(plain);
  });
  it("finds the start of a page in the text, with its picture's description", () => {
    const clean = withoutChartLabels(source);
    const script = speak(clean);
    expect(pageStarts(clean, speak)).toEqual([[1, 0], [2, script.indexOf("Image:")], [3, script.indexOf("Take me")]]);
  });
  it("puts short lines with long pauses where they are heard", () => {
    const script = "One.\n\nTwo.\n\nA much longer sentence that takes the voice a while to say aloud.";
    const pcm = sound([[0.4, 0.9], [0.4, 0.9], [4, 0.2]]);
    const seconds = pcm.length / 2 / RATE;
    const heard = heardTimes(script, [{ text: script, start: 0, end: seconds }], pcm, RATE);
    expect(heard.find(([p]) => p === 6)![1]).toBeCloseTo(1.3, 1);
    expect(heard.find(([p]) => p === 12)![1]).toBeCloseTo(2.6, 1);
    expect(turnAt(heard, 12, seconds) * seconds).toBeCloseTo(2.3, 1);
    expect(turnAt(heard, 0, seconds)).toBe(0);
  });
  it("sound without any pause still gives an order", () => {
    const pcm = sound([[3, 0]]);
    const heard = heardTimes("One. Two. Three.", [{ text: "One. Two. Three.", start: 0, end: 3 }], pcm, RATE);
    expect(turnAt(heard, 8, 3)).toBeGreaterThan(0.2);
  });
  it("saved times are used as they are", () => {
    const pages = heardPages([[1, 0], [2, 6]], [[0, 0], [6, 5], [10, 10]], 10)!;
    expect(pages).toBe('{"heard":[[1,0],[2,0.47]]}');
    const parts = listenPages({
      sections: [{ title: "", content: "[[P:1]]\nFirst words.\n[[P:2]]\nSecond words." }],
      fileType: "pdf", mode: "read", pageList: null,
      segments: [{ idx: 0, script: "First words.\nSecond words.", pages }],
    });
    expect(parts[0].pages.map((p) => [p.page, p.from])).toEqual([[1, 0], [2, 0.47]]);
    expect(startsFromShares("[[1,0],[2,0.5]]", 200)).toEqual([[1, 0], [2, 100]]);
    expect(startsFromShares(pages, 200)).toEqual([]);
  });
});
