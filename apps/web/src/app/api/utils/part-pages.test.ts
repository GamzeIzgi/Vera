import { describe, expect, it, vi } from "vitest";
vi.mock("./sql", () => ({ default: () => [] }));
import { documentPages, listenPages, matchSummary, spansOf } from "./part-pages";

const img = (n: number) => `[[IMG:https://x.r2.dev/${n}.png|SKIP]]`;
const page = (n: number, text: string) => `[[P:${n}]]\n\n${img(n)}\n\n${text}`;
const base = { fileType: "pdf", pageList: null };
const sections = [
  { title: "", content: [page(1, "First words here.\nMore of the first page."), page(2, "Second page starts.\nAnd ends.")].join("\n\n") },
  { title: "", content: `[[P:31]]\nA late page without a picture.` },
];

describe("page view", () => {
  it("Read: finds where each page starts, across parts", () => {
    const parts = listenPages({
      ...base,
      sections,
      mode: "read",
      segments: [
        { idx: 0, script: "First words here.\nMore of the first page.\n\nSecond page starts." },
        { idx: 1, script: "And ends.\nA late page without a picture." },
      ],
    });
    expect(parts[0].pages.map((p) => p.page)).toEqual([1, 2]);
    expect(parts[0].pages[0]).toMatchObject({ from: 0, image: "https://x.r2.dev/1.png" });
    expect(parts[0].pages[1].from).toBeGreaterThan(0.6);
    expect(parts[1].pages.map((p) => p.page)).toEqual([2, 31]);
    expect(parts[1].pages[1].image).toBe("");
  });
  it("Explain: uses the saved pages, and shows none for older listens", () => {
    const run = (pages: string | null) =>
      listenPages({ ...base, sections, mode: "explain", segments: [{ idx: 0, script: "So…", pages }] })[0].pages;
    expect(run("[[1,0],[2,0.5]]").map((p) => [p.page, p.from])).toEqual([[1, 0], [2, 0.5]]);
    expect(run(null)).toEqual([]);
    expect(run("broken")).toEqual([]);
  });
  it("translated Read falls back to the saved pages", () => {
    const parts = listenPages({
      ...base, sections, mode: "read",
      segments: [{ idx: 0, script: "Burada ilk kelimeler.", pages: "[[1,0]]" }],
    });
    expect(parts[0].pages.map((p) => p.page)).toEqual([1]);
  });
  it("saves the pages of a new part by their share of the text", () => {
    const body = "word ".repeat(40).trim();
    expect(spansOf(`${page(1, body)}\n\n${page(2, body)}`, false)).toEqual([
      { page: 1, from: 0 },
      { page: 2, from: 0.5 },
    ]);
  });
  it("uses the measured end of a page's text", () => {
    const parts = listenPages({
      ...base, mode: "read",
      sections: [{ title: "", content: "[[P:1]]\n\n[[IMG:https://x.r2.dev/1.png#end=52|SKIP]]\n\nBig letters." }],
      segments: [{ idx: 0, script: "Big letters." }],
    });
    expect(parts[0].pages[0]).toMatchObject({ image: "https://x.r2.dev/1.png", fill: 0.52 });
  });
  it("files without page pictures have no page view", () => {
    expect(listenPages({ ...base, fileType: "docx", sections, mode: "read", segments: [{ idx: 0, script: "x" }] })).toEqual([]);
    expect(documentPages(sections).get(31)?.image).toBeNull();
  });
  it("matches summary sentences to their pages and ignores vague ones", () => {
    const pages = new Map([
      [1, "Energy demand doubled in Norway during 2031."],
      [2, "Hospitals trained 4500 nurses with virtual patients."],
      [3, "Farmers planted mangroves along the coast of Kenya."],
    ]);
    const s = "Norway doubled its energy demand. This is important. Hospitals trained 4500 nurses.";
    expect(matchSummary(s, pages).map((p) => p.page)).toEqual([1, 2]);
    expect(matchSummary("Bu belge toplantılar hakkında.", pages)).toEqual([]);
  });
});
