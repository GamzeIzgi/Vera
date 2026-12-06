import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/privacy"], disallow: ["/api/", "/library", "/belge/", "/dinle/", "/account"] }],
    sitemap: "https://heyvera.live/sitemap.xml",
    host: "https://heyvera.live",
  };
}
