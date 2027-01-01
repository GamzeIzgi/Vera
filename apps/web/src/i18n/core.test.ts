import { describe, expect, it } from "vitest";
import { pickLang, translator } from "./core";
import { dictFor } from "./server";
import { ORDER, STRINGS } from "./strings";

describe("languages", () => {
  it("picks the choice, then the browser's language, then English", () => {
    expect(pickLang("fr", "de")).toBe("fr");
    expect(pickLang(undefined, "ja,de-AT;q=0.8,en;q=0.9")).toBe("en");
    expect(pickLang("xx", "pt-PT,en;q=0.5")).toBe("pt");
    expect(pickLang(undefined, null)).toBe("en");
  });
  it("uses the right plural and translates server messages with numbers", () => {
    const pl = translator("pl", dictFor("pl"));
    expect([1, 3, 5, 12, 22].map((n) => pl.tn("{n} page", "{n} pages", n))).toEqual([
      "1 strona", "3 strony", "5 stron", "12 stron", "22 strony",
    ]);
    expect(translator("de", dictFor("de")).tServer("The file is too large. The maximum is 25 MB.")).toContain("25 MB");
    expect(translator("en", {}).tn("{n} page", "{n} pages", 1)).toBe("1 page");
  });
  it("has every text in every language", () => {
    for (const [key, values] of Object.entries(STRINGS)) {
      expect(values.length, key).toBe(ORDER.length);
      expect(values.every(Boolean), key).toBe(true);
    }
  });
});
