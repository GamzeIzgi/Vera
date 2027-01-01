import { redirect } from "next/navigation";
import { Home, homeMetadata, homePath, type Search } from "@/components/landing/home";
import { visitorLang } from "@/i18n/server";

export const metadata = homeMetadata("en");

// "/": the home page in English. Visitors whose browser (or earlier choice) is one of the
// other languages go to that language's page; search engines send no language and stay here.
export default async function HomePage({ searchParams }: { searchParams: Search }) {
  const lang = await visitorLang();
  if (lang !== "en") {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(await searchParams))
      for (const v of [value ?? []].flat()) query.append(key, v);
    redirect(homePath(lang) + (query.size ? `?${query}` : ""));
  }
  return <Home lang="en" searchParams={searchParams} />;
}
