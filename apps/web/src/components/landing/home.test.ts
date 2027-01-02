import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("@/lib/stripe", () => ({ billingEnabled: () => false }));
import { LANGS } from "@/i18n/core";
import { homeMetadata } from "./home";

describe("home page in search results", () => {
  it("has a title and description of its own in every language, short enough to be shown whole", () => {
    const titles = new Set<string>();
    for (const [lang] of LANGS) {
      const m = homeMetadata(lang);
      const title = (m.title as { absolute: string }).absolute;
      titles.add(title);
      expect(title.length, title).toBeLessThanOrEqual(60);
      expect(m.description!.length, m.description!).toBeLessThanOrEqual(160);
      expect(m.alternates!.canonical).toBe(lang === "en" ? "/" : `/${lang}`);
    }
    expect(titles.size).toBe(LANGS.length);
  });
});
