// Server side: the texts of one language, and the language of a visitor.
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, pickLang, type Dict, type Lang } from "./core";
import { ORDER, STRINGS } from "./strings";

const cache = new Map<Lang, Dict>();

export function dictFor(lang: Lang): Dict {
  if (lang === "en") return {};
  let dict = cache.get(lang);
  if (!dict) {
    const i = ORDER.indexOf(lang);
    dict = Object.fromEntries(Object.entries(STRINGS).map(([key, values]) => [key, values[i]]));
    cache.set(lang, dict);
  }
  return dict;
}

export async function visitorLang(): Promise<Lang> {
  return pickLang((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get("accept-language"));
}
