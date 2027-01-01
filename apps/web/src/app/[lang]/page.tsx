import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Home, homeMetadata, type Search } from "@/components/landing/home";
import { isLang } from "@/i18n/core";

type Params = Promise<{ lang: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? homeMetadata(lang) : {};
}

// "/de", "/fr", "/tr"…: the home page in that language.
export default async function LangHomePage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  if (lang === "en") redirect("/");
  return <Home lang={lang} searchParams={searchParams} />;
}
