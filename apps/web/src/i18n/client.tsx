"use client";

// Language for the signed-in pages (library, document, player, account).

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { isLang, LANG_COOKIE, LANGS, LOCALE, translator, type Dict, type Lang, type Translator, type Vars } from "./core";

const english = translator("en", {});
const Ctx = createContext<Translator>(english);

// For helper functions outside components. Only set in the browser: on the server several
// visitors are served at once.
let current: Translator = english;
export const t = (key: string, vars?: Vars) => current.t(key, vars);
export const tn = (one: string, other: string, n: number, vars?: Vars) => current.tn(one, other, n, vars);
export const tServer = (message: string) => current.tServer(message);
export const language = () => current.lang;
export const locale = () => LOCALE[current.lang];

export function rememberLang(lang: Lang) {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=31536000; samesite=lax`;
}

export function LangProvider({
  lang,
  dict,
  fixed = false,
  children,
}: {
  lang: Lang;
  dict: Dict;
  fixed?: boolean; // the address decides the language (home pages)
  children: ReactNode;
}) {
  const value = useMemo(() => translator(lang, dict), [lang, dict]);
  if (typeof window !== "undefined") current = value;
  useEffect(() => {
    document.documentElement.lang = lang;
    // The iPhone app opens the e-mail sign-in with its own language (?lang=de).
    if (fixed) return;
    const asked = new URLSearchParams(window.location.search).get("lang");
    if (isLang(asked) && asked !== lang) {
      rememberLang(asked);
      if (document.cookie.includes(`${LANG_COOKIE}=${asked}`)) window.location.reload();
    }
  }, [lang, fixed]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx);

/** Language list. On the home page it opens that language's page, elsewhere it reloads. */
export function LangSelect({
  lang,
  label,
  home = false,
  className,
}: {
  lang: Lang;
  label: string;
  home?: boolean;
  className?: string;
}) {
  return (
    // Shows the short code; the (invisible) list with the full names lies on top of it.
    <span className={className} style={{ position: "relative", display: "inline-grid", placeItems: "center" }}>
      <span aria-hidden="true">{lang.toUpperCase()}</span>
      <select
        aria-label={label}
        title={label}
        value={lang}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", fontSize: 16 }}
        onChange={(e) => {
          const next = e.target.value as Lang;
          rememberLang(next);
          if (home) window.location.href = next === "en" ? "/" : `/${next}`;
          else window.location.reload();
        }}
      >
        {LANGS.map(([code, name]) => (
          <option key={code} value={code} lang={code} style={{ color: "#0b0f14", background: "#fff" }}>
            {name}
          </option>
        ))}
      </select>
    </span>
  );
}
