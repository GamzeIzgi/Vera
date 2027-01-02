import { describe, expect, it } from "vitest";
import { GUIDES, guideLanguages, guidesFor } from "./guides";
import { guideMetadata } from "./GuidePage";

describe("guides in German and Turkish", () => {
  it("each belongs to an English page and fits in a search result", () => {
    for (const lang of ["de", "tr"] as const) {
      const list = guidesFor(lang);
      expect(list.length).toBe(GUIDES.filter((g) => !g.unlisted).length);
      for (const g of list) {
        expect(GUIDES.some((x) => x.slug === g.en), g.slug).toBe(true);
        expect(`${g.title} | HeyVera`.length, g.title).toBeLessThanOrEqual(60);
        expect(g.description.length, g.description).toBeLessThanOrEqual(160);
        expect(guideMetadata(g.slug, lang).alternates!.canonical).toBe(`/${lang}/${g.slug}`);
      }
    }
  });
  it("names the same page in every language that has it", () => {
    expect(guideLanguages(GUIDES[0])).toEqual({
      en: "/pdf-to-audio",
      de: "/de/pdf-vorlesen-lassen",
      tr: "/tr/pdf-sesli-okuma",
      "x-default": "/pdf-to-audio",
    });
    expect(guideLanguages(GUIDES.find((g) => g.unlisted)!)).toBeUndefined();
  });
});
