/**
 * App language. The English text is the key: t('Listen now'). Translations are in
 * strings.ts; a text without one is shown in English.
 * The app follows the phone's language until another one is chosen in My account.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Settings } from 'react-native';
import { create } from 'zustand';
import { ORDER, STRINGS } from './strings';

export type UiLang = 'en' | (typeof ORDER)[number];
export type LangPref = 'system' | UiLang;
type Vars = Record<string, string | number>;

/** Each language in its own name, for the list in My account. */
export const UI_LANGS: [UiLang, string][] = [
  ['en', 'English'],
  ['de', 'Deutsch'],
  ['es', 'Español'],
  ['fr', 'Français'],
  ['id', 'Bahasa Indonesia'],
  ['it', 'Italiano'],
  ['nl', 'Nederlands'],
  ['pl', 'Polski'],
  ['pt', 'Português'],
  ['tr', 'Türkçe'],
];
const isLang = (v: unknown): v is UiLang => UI_LANGS.some(([code]) => code === v);

const KEY = 'vera-language';
const LOCALE: Record<UiLang, string> = {
  en: 'en-GB', de: 'de-DE', es: 'es-ES', fr: 'fr-FR', id: 'id-ID',
  it: 'it-IT', nl: 'nl-NL', pl: 'pl-PL', pt: 'pt-BR', tr: 'tr-TR',
};

/** The first of the phone's languages that HeyVera has. */
export function phoneLang(): UiLang {
  let wanted: string[] = [];
  try {
    if (Platform.OS === 'ios') wanted = (Settings.get('AppleLanguages') as string[]) ?? [];
    else if (Platform.OS === 'web') wanted = [...(navigator.languages ?? [])];
    if (!wanted.length) wanted = [Intl.DateTimeFormat().resolvedOptions().locale];
  } catch {}
  for (const w of wanted) {
    // "in" is the old code for Indonesian.
    const code = String(w).toLowerCase().split(/[-_]/)[0].replace(/^in$/, 'id');
    if (isLang(code)) return code;
  }
  return 'en';
}

interface LangState {
  pref: LangPref;
  lang: UiLang;
  loaded: boolean;
  load: () => Promise<void>;
  setPref: (p: LangPref) => void;
}

export const useLang = create<LangState>((set, get) => ({
  pref: 'system',
  lang: phoneLang(),
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    try {
      const v = await AsyncStorage.getItem(KEY);
      if (isLang(v)) set({ pref: v, lang: v });
    } catch {}
    set({ loaded: true });
  },
  setPref: (p) => {
    set({ pref: p, lang: p === 'system' ? phoneLang() : p });
    AsyncStorage.setItem(KEY, p).catch(() => {});
  },
}));

/** Texts that were asked for and have no translation (read by the check script). */
export const missing = new Set<string>();

const fill = (text: string, vars?: Vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text;

function find(key: string, lang: UiLang): string | null {
  if (lang === 'en') return null;
  const own = Object.prototype.hasOwnProperty.call(STRINGS, key) ? STRINGS[key][ORDER.indexOf(lang)] : undefined;
  if (own === undefined && __DEV__) missing.add(key);
  return own ?? null;
}

function translate(lang: UiLang, key: string, vars?: Vars): string {
  return fill(find(key, lang) ?? key, vars);
}

/**
 * A text with a number, {n}. The plural is the key; its translation holds the forms,
 * separated by "|": one|other, for Polish one|few|many, or a single form for all.
 */
function translateCount(lang: UiLang, one: string, other: string, n: number, vars?: Vars): string {
  const all = { n, ...vars };
  const text = find(other, lang);
  if (text === null) return fill(n === 1 ? one : other, all);
  const forms = text.split('|');
  let i: number;
  if (lang === 'pl') {
    const d = n % 10;
    const h = n % 100;
    i = n === 1 ? 0 : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 1 : 2;
  } else if (lang === 'fr' || lang === 'pt') i = n <= 1 ? 0 : 1;
  else i = n === 1 ? 0 : 1;
  return fill(forms[Math.min(i, forms.length - 1)], all);
}

/** For code outside components. In components use useT(), which follows a change of language. */
export const t = (key: string, vars?: Vars) => translate(useLang.getState().lang, key, vars);
export const tn = (one: string, other: string, n: number, vars?: Vars) =>
  translateCount(useLang.getState().lang, one, other, n, vars);

export function useT() {
  const lang = useLang((s) => s.lang);
  return {
    lang,
    t: (key: string, vars?: Vars) => translate(lang, key, vars),
    tn: (one: string, other: string, n: number, vars?: Vars) => translateCount(lang, one, other, n, vars),
  };
}

export const locale = () => LOCALE[useLang.getState().lang];

// Messages of the server that hold a number or a name.
const SERVER: [RegExp, string, string[]][] = [
  [/^Something went wrong \((\d+)\)\.$/, 'Something went wrong ({code}).', ['code']],
  [/^The page could not be opened \(error (\d+)\)\.$/, 'The page could not be opened (error {code}).', ['code']],
  [/^The file is too large\. The maximum is (\d+) MB\.$/, 'The file is too large. The maximum is {mb} MB.', ['mb']],
  [
    /^This is too long for one summary\. Choose up to about (\d+) pages .*$/,
    'This is too long for one summary. Choose up to about {n} pages under Pages, or use Explain for the whole document.',
    ['n'],
  ],
  [
    /^That is about (\d+) hours of listening \((\d+) parts\).*$/,
    'That is about {h} hours of listening ({n} parts), more than one listen can hold. Choose pages under Pages, for example 1-40.',
    ['h', 'n'],
  ],
  [
    /^The text can be downloaded when all parts are ready \((\d+)\/(\d+)\)\.$/,
    'The text can be downloaded when all parts are ready ({a}/{b}).',
    ['a', 'b'],
  ],
];

/** A message of the server in the app's language, or as it came. */
export function tServer(message: string): string {
  for (const [re, key, names] of SERVER) {
    const m = message.match(re);
    if (m) return t(key, Object.fromEntries(names.map((name, i) => [name, m[i + 1]])));
  }
  return t(message);
}
