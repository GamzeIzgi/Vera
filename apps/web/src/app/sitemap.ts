import type { MetadataRoute } from "next";
import { homeLanguages, homePath } from "@/components/landing/home";
import { LANGS } from "@/i18n/core";
import { GUIDES } from "@/components/landing/guides";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...LANGS.map(([code]) => ({
      url: `https://heyvera.live${homePath(code)}`,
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
