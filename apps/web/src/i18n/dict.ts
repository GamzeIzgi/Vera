// Server side: the texts of one language.
import type { Dict, Lang } from "./core";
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
