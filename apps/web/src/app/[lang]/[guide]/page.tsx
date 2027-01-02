import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GuidePage, { guideMetadata } from "@/components/landing/GuidePage";
import { findGuide } from "@/components/landing/guides";
import { isLang } from "@/i18n/core";

type Params = Promise<{ lang: string; guide: string }>;

// "/de/pdf-vorlesen-lassen", "/tr/pdf-sesli-okuma"…: the guides in German and Turkish.
// The English ones have their own folders (app/pdf-to-audio…).
const find = async (params: Params) => {
  const { lang, guide } = await params;
  return isLang(lang) && lang !== "en" && findGuide(lang, guide) ? { lang, slug: guide } : null;
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const x = await find(params);
  return x ? guideMetadata(x.slug, x.lang) : {};
}

export default async function TranslatedGuidePage({ params }: { params: Params }) {
  const x = await find(params);
  if (!x) notFound();
  return <GuidePage slug={x.slug} lang={x.lang} />;
}
