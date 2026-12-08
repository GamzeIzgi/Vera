import type { MetadataRoute } from "next";
import { GUIDES } from "@/components/landing/guides";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://heyvera.live/", changeFrequency: "monthly", priority: 1 },
    { url: "https://heyvera.live/privacy", changeFrequency: "yearly", priority: 0.3 },
    { url: "https://heyvera.live/impressum", changeFrequency: "yearly", priority: 0.2 },
    ...GUIDES.map((g) => ({
      url: `https://heyvera.live/${g.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
