import type { Metadata } from "next";
import Library from "@/components/vera/Library";
import { translator } from "@/i18n/core";
import { dictFor, visitorLang } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await visitorLang();
  return { title: translator(lang, dictFor(lang)).t("Library"), robots: { index: false } };
}

// The signed-in user's documents and listens. (Signed out, it offers sign-in.)
export default function LibraryPage() {
  return <Library />;
}
