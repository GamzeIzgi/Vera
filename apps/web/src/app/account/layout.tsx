import type { Metadata } from "next";

export { default } from "@/i18n/VisitorLang";

// Private or sign-in page: not in search results.
export const metadata: Metadata = { robots: { index: false, follow: true } };
