import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://heyvera.live/", changeFrequency: "monthly", priority: 1 },
    { url: "https://heyvera.live/privacy", changeFrequency: "yearly", priority: 0.3 },
    { url: "https://heyvera.live/impressum", changeFrequency: "yearly", priority: 0.2 },
  ];
}
