import { LOCALE, type Lang } from "./core";

/** 7.99 → "€7.99" in English, "7,99 €" in German; no cents for whole euros. */
export const euro = (amount: number, lang: Lang) =>
  new Intl.NumberFormat(LOCALE[lang], {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
