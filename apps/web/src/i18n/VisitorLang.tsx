// Gives the pages below it the visitor's language (used by the layouts of the app pages).
import type { ReactNode } from "react";
import { LangProvider } from "./client";
import { dictFor, visitorLang } from "./server";

export default async function VisitorLang({ children }: { children: ReactNode }) {
  const lang = await visitorLang();
  return (
    <LangProvider lang={lang} dict={dictFor(lang)}>
      {children}
    </LangProvider>
  );
}
