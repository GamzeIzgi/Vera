import { describe, expect, it } from "vitest";
import { forListening, withoutPageHeaders, withoutReferences } from "./references";

describe("source notes", () => {
  it("leaves out footnotes at the bottom of a page, wrapped lines too", () => {
    const page = [
      "[[P:2]]",
      "Hands are hard to copy.",
      "In 2025 there were 27 joints to build.",
      "1 Baxter C. Human hands are astonishing tools. January 21, 2025. Accessed January 27,",
      "2026. https://www.example.com/why-hands",
      "3 Solving a cube with a robot hand. Accessed January 27, 2026. https://example.com/cube/",
      "rest-of-the-address",
      "[[P:3]]",
      "The text goes on.",
    ].join("\n");
    expect(withoutReferences(page)).toBe(
      "[[P:2]]\nHands are hard to copy.\nIn 2025 there were 27 joints to build.\n[[P:3]]\nThe text goes on."
    );
  });
  it("leaves out a list of references with its heading", () => {
    expect(
      withoutReferences(
        "Last words.\nReferences:\n→ A history. Accessed May 5, 2026. https://a.b/c\n→ B. Humanoids. Morgan\nStanley. https://x.y/z\n→ C. News. Accessed May 6, 2026. https://d.e"
      )
    ).toBe("Last words.");
  });
  it("knows other languages", () => {
    expect(withoutReferences("Metin.\n1 Yılmaz A. Rapor. Erişim: 3 Mayıs 2026. https://a.b")).toBe("Metin.");
    expect(withoutReferences("Text.\n1 Meier. Bericht. Abgerufen am 3. Mai 2026. https://a.b")).toBe("Text.");
  });
  it("keeps instructions with links, numbered lists and sources followed by text", () => {
    for (const t of [
      "To begin:\n1 Open https://example.com/start\n2 Sign in at https://example.com/login",
      "Goals:\n1 Grow sales\n2 Hire ten people",
      "1 Smith. Accessed May 5, 2026. https://a.b\n\nThis paragraph\nis long\nand is\nnot a\nsource\nat all.",
      "The archive was accessed January 27, 2026 by two people.",
    ])
      expect(withoutReferences(t)).toBe(t);
  });
});

describe("page headers", () => {
  const page = (n: number, body: string) => `[[P:${n}]]\n${n} ©2026 Publisher Title of the report\n${body}`;
  it("leaves out a header that carries the page number", () => {
    const [text] = withoutPageHeaders([[page(5, "Five"), page(6, "Six"), page(7, "Seven")].join("\n")]);
    expect(text).not.toContain("Publisher");
    expect(text).toContain("Six");
  });
  it("keeps short numbered headings and lines on fewer pages", () => {
    const steps = "[[P:1]]\nStep 1\na\n[[P:2]]\nStep 2\nb\n[[P:3]]\nStep 3\nc";
    expect(withoutPageHeaders([steps])).toEqual([steps]);
    const two = [page(5, "Five"), page(6, "Six")].join("\n");
    expect(withoutPageHeaders([two])).toEqual([two]);
  });
});

it("reads the references when nothing else was chosen", () => {
  const only = [{ content: "[[P:9]]\nReferences\n1 A. Accessed May 5, 2026. https://a.b" }];
  expect(forListening(only)).toEqual(only);
});
