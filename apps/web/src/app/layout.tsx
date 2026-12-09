import type { ReactNode } from "react";
import { themeInitScript } from "@/components/landing/theme-script";
import type { Metadata } from "next";
import "./global.css";
import { Providers } from "./providers";

const SITE = "https://heyvera.live";
const DESCRIPTION =
  "HeyVera turns your PDFs, slide decks, Word files and web articles into audio. Listen word for word, explained in plain language, or as a five-minute summary, on the commute, the drive or the run.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || SITE),
  title: {
    default: "HeyVera: listen to your documents",
    template: "%s | HeyVera",
  },
  description: DESCRIPTION,
  applicationName: "HeyVera",
  keywords: [
    "listen to PDF",
    "PDF to audio",
    "document reader",
    "text to speech",
    "read aloud app",
    "PowerPoint to audio",
    "Word to audio",
    "article to audio",
    "document summary",
    "audio summary",
    "commute learning",
    "study by listening",
    "Voice Enhanced Reading Assistant",
    "heyvera",
    "Hey Vera",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: SITE,
    siteName: "HeyVera",
    title: "HeyVera: listen to your documents",
    description: DESCRIPTION,
    images: [{ url: "/og-heyvera.png", width: 1200, height: 630, alt: "HeyVera: documents you can listen to" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "HeyVera: listen to your documents",
    description: DESCRIPTION,
    images: ["/og-heyvera.png"],
  },
  // Google Search Console "HTML tag" verification: set GOOGLE_SITE_VERIFICATION in Vercel.
  ...(process.env.GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }
    : {}),
  // Safari on iPhone shows a "HeyVera: open in the App Store" banner.
  itunes: { appId: "6843930394" },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.png", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Applies the remembered light/dark choice before the page paints (all pages). */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css"
        />
        {/* Vercel Web Analytics: cookieless visitor counts (enabled in the Vercel project). */}
        <script defer src="/_vercel/insights/script.js" />
      </head>
      <body className="bg-[var(--c-bg)] text-[var(--c-text)]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}