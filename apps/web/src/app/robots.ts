import type { MetadataRoute } from "next";

// Search engines may visit every page. The signed-in pages (library, account, documents,
// listens) say "noindex" themselves (their layout.tsx): a page blocked here could still be
// listed by its address, because the search engine would never read its "noindex".
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }],
    sitemap: "https://heyvera.live/sitemap.xml",
  };
}
