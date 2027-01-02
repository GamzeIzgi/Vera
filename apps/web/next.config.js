const path = require("node:path");

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    validateRSCRequestHeaders: false,
    prefetchInlining: false,
  },
  env: {
    NEXT_PUBLIC_APP_URL: process.env.APP_URL,
    NEXT_PUBLIC_CREATE_BASE_URL: process.env.APP_URL,
  },
  serverExternalPackages: [
    "@neondatabase/serverless",
    "ws",
    "@better-auth/kysely-adapter",
    "kysely",
    "pdf-parse",
    "@napi-rs/canvas", // used by pdf-parse; must not be bundled on Vercel
    "jsdom", // web page reading (extract-flow.ts); loads files at runtime
  ],
  // Fonts for drawing PDF pages (extract.ts, pdfFontOptions): read at runtime, so Next.js
  // can't see that they are needed.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  outputFileTracingIncludes: {
    "/api/documents": [
      "../../node_modules/pdfjs-dist/standard_fonts/**",
      "../../node_modules/pdfjs-dist/cmaps/**",
    ],
  },
  // Resolve leftover `@auth/create` imports to local shims (see src/lib/auth-create-compat).
  turbopack: {
    resolveAlias: {
      "@auth/create/react": './src/lib/auth-create-compat/react.tsx',
      "@auth/create": './src/lib/auth-create-compat/index.ts',
    },
  },
  webpack: (config) => {
    config.resolve = config.resolve ?? {};
    config.resolve.alias = {
      ...config.resolve.alias,
      "@auth/create/react": path.join(
        __dirname,
        "src/lib/auth-create-compat/react.tsx"
      ),
      "@auth/create": path.join(
        __dirname,
        "src/lib/auth-create-compat/index.ts"
      ),
    };
    return config;
  },
  // The language of the translated home pages and guides, for search engines (src/app/[lang]).
  async headers() {
    return ["de", "es", "fr", "id", "it", "nl", "pl", "pt", "tr"].map((lang) => ({
      source: `/${lang}/:guide*`,
      headers: [{ key: "Content-Language", value: lang }],
    }));
  },
  rewrites() {
    return [];
  },
};

module.exports = nextConfig;