// Languages of the website. The English text is the key; translations are in strings.ts
// (only read on the server, which sends the page the texts of one language).
// Same rules as the iPhone app (apps/mobile/src/i18n).

export const LANGS = [
  ["en", "English"],
  ["de", "Deutsch"],
  ["es", "Español"],
  ["fr", "Français"],
  ["id", "Bahasa Indonesia"],
  ["it", "Italiano"],
  ["nl", "Nederlands"],
  ["pl", "Polski"],
  ["pt", "Português"],
  ["tr", "Türkçe"],
] as const;
export type Lang = (typeof LANGS)[number][0];
export type Dict = Record<string, string>;
export type Vars = Record<string, string | number>;

export const LANG_COOKIE = "vera-lang";
export const LOCALE: Record<Lang, string> = {
  en: "en-GB", de: "de-DE", es: "es-ES", fr: "fr-FR", id: "id-ID",
  it: "it-IT", nl: "nl-NL", pl: "pl-PL", pt: "pt-BR", tr: "tr-TR",
};
export const isLang = (v: unknown): v is Lang => LANGS.some(([code]) => code === v);

/** The chosen language, or the first one of the browser that the site has. */
export function pickLang(cookie: string | undefined, acceptLanguage: string | null): Lang {
  if (isLang(cookie)) return cookie;
  const wanted = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { code: tag.toLowerCase().split("-")[0], q: q === undefined ? 1 : Number(q) || 0 };
    })
    .filter((w) => w.q > 0)
    .sort((a, b) => b.q - a.q);
  return wanted.map((w) => w.code).find(isLang) ?? "en";
}

const fill = (text: string, vars?: Vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text;

/** Form of a number: one|other, Polish one|few|many, or one form for all. */
function pluralForm(lang: Lang, n: number): number {
  if (lang === "pl") {
    const d = n % 10;
    const h = n % 100;
    return n === 1 ? 0 : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 1 : 2;
  }
  if (lang === "fr" || lang === "pt") return n <= 1 ? 0 : 1;
  return n === 1 ? 0 : 1;
}

// Messages of the server that hold a number.
const SERVER: [RegExp, string, string[]][] = [
  [/^The file is too large\. The maximum is (\d+) MB\.$/, "The file is too large. The maximum is {mb} MB.", ["mb"]],
  [/^The page could not be opened \(error (\d+)\)\.$/, "The page could not be opened (error {code}).", ["code"]],
  [
    /^This is too long for one summary\. Choose up to about (\d+) pages .*$/,
    "This is too long for one summary. Choose up to about {n} pages under Pages, or use Explain for the whole document.",
    ["n"],
  ],
  [
    /^That is about (\d+) hours of listening \((\d+) parts\).*$/,
    "That is about {h} hours of listening ({n} parts), more than one listen can hold. Choose pages under Pages, for example 1-40.",
    ["h", "n"],
  ],
  [
    /^The text can be downloaded when all parts are ready \((\d+)\/(\d+)\)\.$/,
    "The text can be downloaded when all parts are ready ({a}/{b}).",
    ["a", "b"],
  ],
];

export interface Translator {
  lang: Lang;
  t: (key: string, vars?: Vars) => string;
  /** With a number, {n}. The plural is the key of the translation. */
  tn: (one: string, other: string, n: number, vars?: Vars) => string;
  /** A message of the server, or as it came when it has no translation. */
  tServer: (message: string) => string;
}

export function translator(lang: Lang, dict: Dict): Translator {
  const find = (key: string) => (Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined);
  const t = (key: string, vars?: Vars) => fill(find(key) ?? key, vars);
  return {
    lang,
    t,
    tn: (one, other, n, vars) => {
      const forms = find(other)?.split("|");
      const text = forms ? forms[Math.min(pluralForm(lang, n), forms.length - 1)] : n === 1 ? one : other;
      return fill(text, { n, ...vars });
    },
    tServer: (message) => {
      for (const [re, key, names] of SERVER) {
        const m = message.match(re);
        if (m) return t(key, Object.fromEntries(names.map((name, i) => [name, m[i + 1]])));
      }
      return t(message);
    },
  };
}
