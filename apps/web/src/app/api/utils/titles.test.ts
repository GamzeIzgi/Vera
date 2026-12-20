import { describe, expect, it, vi } from "vitest";

vi.mock("./sql", () => ({ default: vi.fn() }));
vi.mock("./llm", () => ({ generateText: vi.fn() }));

import { findHeading, partTitles } from "./titles";
import { excerpt, parseTitles, titlesPrompt } from "./ai-titles";

const chart =
  "[[P:24]]\n-40% -20% 0% 20%\nSecurity management specialists\nProcess automation specialists\nAI and machine learning specialists\nNurses";

describe("guessed titles", () => {
  it("does not take rows of a chart or table", () => {
    expect(findHeading(chart)).toBeNull();
    expect(
      findHeading("[[P:24]]\nmedical practitioners\nSpecialist medical practitioners\nChemical processing plant operators\nFood scientists and technologists")
    ).toBeNull();
  });
  it("sees a list that begins at the last line it looks at", () => {
    expect(findHeading("a\nb\nc\nd\ne\nf\ng\nFirst row\nSecond row\nThird row")).toBeNull();
  });
  it("keeps real headings", () => {
    expect(findHeading("[[P:3]]\nJobs outlook\nAs evidenced in the previous chapter, employers\nanticipate a")).toBe("Jobs outlook");
    expect(findHeading("2.1 Growing jobs\nOverview\nEmployers were asked which job roles they\nexpect")).toBe("2.1 Growing jobs");
  });
  it("keeps a heading above a subheading and a paragraph", () => {
    expect(findHeading("Jobs outlook\nOverview\nEmployers were asked which job roles they\nexpect")).toBe("Jobs outlook");
  });
  it("names a part that is only a picture after its page", () => {
    const parts = [
      { text: "[[P:23]]\nJobs outlook\nAs evidenced in the previous chapter, employers\nanticipate", sectionTitle: "" },
      { text: "[[P:24]]\n[[IMG:https://x.dev/a.png]]", sectionTitle: "Security management specialists" },
    ];
    expect(partTitles(parts, new Set())).toEqual(["Jobs outlook", "Page 24"]);
  });
  it("numbers parts of the same page", () => {
    const p = { text: "[[P:22]]\nand so on it goes.", sectionTitle: "Page 22" };
    expect(partTitles([p, p, p], new Set())[2]).toMatch(/\(3\)$/);
  });
});

describe("AI titles", () => {
  it("reads numbered lines and leaves gaps as null", () => {
    expect(parseTitles('1. Fastest-growing jobs\n**2.** "Cashiers and clerks."\n3. -\n9. Too many', 4)).toEqual([
      "Fastest-growing jobs",
      "Cashiers and clerks",
      null,
      null,
    ]);
  });
  it("shows visuals by their description, never by address", () => {
    const t = "[[P:23]]\n[[IMG:https://x.dev/a.png|Fastest growing jobs]]\n[[IMG:https://x.dev/b.png]]\n[[IMG:https://x.dev/c.png|SKIP]]\nNurses";
    expect(excerpt(t, 200)).toBe("(Figure: Fastest growing jobs) Nurses");
  });
  it("asks for the listening language", () => {
    expect(titlesPrompt(["a", ""], "tr")).toMatch(/Turkish[\s\S]*exactly 2 lines[\s\S]*\(no text\)/);
  });
});
