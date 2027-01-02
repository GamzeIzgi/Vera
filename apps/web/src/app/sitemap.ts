import type { MetadataRoute } from "next";
import { homeLanguages, homePath } from "@/components/landing/home";
import { shotUrls } from "@/components/landing/Landing";
import { LANGS } from "@/i18n/core";
import { guideLanguages, guidePath, guidesFor } from "@/components/landing/guides";

// The day the public pages last changed in a way that matters; update it with them.
const UPDATED = "2027-01-02";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...LANGS.map(([code]) => ({
      url: `https://heyvera.live${homePath(code)}`,
      lastModified: UPDATED,
      images: shotUrls(code).map((path) => `https://heyvera.live${path}`),
      changeFrequency: "monthly" as const,
      priority: code === "en" ? 1 : 0.9,
      alternates: { languages: homeLanguages("https://heyvera.live") },
    })),
    { url: "https://heyvera.live/privacy", changeFrequency: "yearly", priority: 0.3 },
    { url: "https://heyvera.live/impressum", changeFrequency: "yearly", priority: 0.2 },
    ...LANGS.flatMap(([code]) =>
      guidesFor(code).map((g) => {
        const languages = guideLanguages(g, "https://heyvera.live");
        return {
          url: `https://heyvera.live${guidePath(code, g)}`,
          lastModified: UPDATED,
          changeFrequency: "monthly" as const,
          priority: 0.7,
          ...(languages && { alternates: { languages } }),
        };
      })
    ),
  ];
}
