import type { MetadataRoute } from "next";
import { homeLanguages, homePath } from "@/components/landing/home";
import { shotUrls } from "@/components/landing/Landing";
import { LANGS } from "@/i18n/core";
import { GUIDES } from "@/components/landing/guides";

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
    ...GUIDES.map((g) => ({
      url: `https://heyvera.live/${g.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
