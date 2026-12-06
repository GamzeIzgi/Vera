// Languages Vera can read and speak (v0.7), and a light document-language detector.

export const LANGUAGES = ['en', 'tr', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl', 'id'] as const;
export type Language = (typeof LANGUAGES)[number];

export function isLanguage(v: unknown): v is Language {
  return typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);
}

// Names used inside the (Turkish) LLM prompts.
export const LANG_NAME_TR: Record<Language, string> = {
  en: 'İngilizce',
  tr: 'Türkçe',
  de: 'Almanca',
  fr: 'Fransızca',
  es: 'İspanyolca',
  it: 'İtalyanca',
  pt: 'Portekizce',
  nl: 'Felemenkçe',
  pl: 'Lehçe',
  id: 'Endonezce',
};

// Label for a spoken visual description ("Image: …") in each language.
export const IMAGE_LABEL: Record<Language, string> = {
  en: 'Image',
  tr: 'Görsel',
  de: 'Bild',
  fr: 'Image',
  es: 'Imagen',
  it: 'Immagine',
  pt: 'Imagem',
  nl: 'Afbeelding',
  pl: 'Obraz',
  id: 'Gambar',
};

// Spoken when a part has nothing to read aloud.
export const NOTHING_TO_READ: Record<Language, string> = {
  en: 'There is no text to read aloud in this part.',
  tr: 'Bu bölümde sesli okunacak metin yok.',
  de: 'In diesem Teil gibt es keinen Text zum Vorlesen.',
  fr: "Cette partie ne contient pas de texte à lire à voix haute.",
  es: 'En esta parte no hay texto para leer en voz alta.',
  it: 'In questa parte non c’è testo da leggere ad alta voce.',
  pt: 'Nesta parte não há texto para ler em voz alta.',
  nl: 'In dit deel staat geen tekst om voor te lezen.',
  pl: 'W tej części nie ma tekstu do przeczytania na głos.',
  id: 'Bagian ini tidak berisi teks untuk dibacakan.',
};

// Frequent short words per language. Counting them is enough to tell these
// six languages apart for a whole document.
const STOPWORDS: Record<Language, string[]> = {
  en: ['the', 'and', 'of', 'to', 'in', 'is', 'that', 'for', 'with', 'are', 'this', 'on', 'as', 'be', 'it', 'by', 'from', 'or', 'an', 'your'],
  tr: ['ve', 'bir', 'bu', 'için', 'ile', 'da', 'de', 'olarak', 'daha', 'çok', 'gibi', 'olan', 'en', 'ya', 'ise', 'veya', 'kadar', 'sonra', 'her', 'değil'],
  de: ['der', 'die', 'und', 'das', 'ist', 'nicht', 'mit', 'den', 'von', 'zu', 'auf', 'für', 'ein', 'eine', 'sich', 'des', 'dem', 'auch', 'werden', 'wir'],
  fr: ['le', 'la', 'les', 'et', 'des', 'est', 'une', 'du', 'que', 'pour', 'dans', 'qui', 'pas', 'sur', 'au', 'avec', 'sont', 'nous', 'vous', 'par'],
  es: ['el', 'la', 'los', 'las', 'y', 'que', 'es', 'por', 'para', 'con', 'una', 'del', 'se', 'no', 'su', 'al', 'como', 'más', 'pero', 'sus'],
  it: ['il', 'la', 'che', 'di', 'e', 'per', 'non', 'una', 'sono', 'con', 'del', 'della', 'gli', 'le', 'si', 'più', 'come', 'anche', 'nel', 'questo'],
  pt: ['não', 'são', 'uma', 'com', 'para', 'os', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'ao', 'mais', 'também', 'pelo', 'pela', 'você', 'é', 'o', 'a', 'e', 'de', 'que', 'as', 'seu', 'sua', 'ele', 'ela'],
  nl: ['het', 'een', 'van', 'en', 'is', 'dat', 'op', 'te', 'zijn', 'voor', 'met', 'niet', 'ook', 'aan', 'er', 'wordt', 'worden', 'bij', 'naar', 'wij'],
  pl: ['i', 'w', 'z', 'na', 'się', 'nie', 'do', 'to', 'że', 'jest', 'jak', 'od', 'po', 'dla', 'przez', 'oraz', 'są', 'czy', 'tym', 'jego'],
  id: ['yang', 'dan', 'di', 'ini', 'itu', 'dengan', 'untuk', 'dari', 'dalam', 'tidak', 'ke', 'akan', 'pada', 'adalah', 'juga', 'atau', 'oleh', 'sebagai', 'kami', 'dapat'],
};

// Most likely language of a text, or null when there is too little text to tell.
export function detectLanguage(text: string): Language | null {
  const sample = text
    .replace(/\[\[[^\]]*\]\]/g, ' ') // page/image markers
    .slice(0, 40000)
    .toLocaleLowerCase('tr');
  const words = sample.match(/[\p{L}']+/gu) || [];
  if (words.length < 15) return null;
  const sets = Object.fromEntries(
    LANGUAGES.map((l) => [l, new Set(STOPWORDS[l])])
  ) as Record<Language, Set<string>>;
  const score = Object.fromEntries(LANGUAGES.map((l) => [l, 0])) as Record<Language, number>;
  for (const w of words) for (const l of LANGUAGES) if (sets[l].has(w)) score[l]++;
  // Letters only Turkish uses are a strong hint.
  score.tr += (sample.match(/[ğış]/g) || []).length * 0.5;
  // Portuguese and Spanish share many words; their own letters tell them apart.
  score.pt += (sample.match(/[ãõ]|ção/g) || []).length * 0.5;
  score.es += (sample.match(/[ñ¿¡]|ción/g) || []).length * 0.5;
  let best: Language = 'en';
  for (const l of LANGUAGES) if (score[l] > score[best]) best = l;
  return score[best] > 0 ? best : null;
}

// Spoken words for slide markers and speaker notes in Read mode.
export const SLIDE_WORD: Record<Language, string> = {
  en: 'Slide',
  tr: 'Slayt',
  de: 'Folie',
  fr: 'Diapositive',
  es: 'Diapositiva',
  it: 'Diapositiva',
  pt: 'Slide',
  nl: 'Dia',
  pl: 'Slajd',
  id: 'Slide',
};
export const NOTES_LABEL: Record<Language, string> = {
  en: 'Speaker notes',
  tr: 'Konuşmacı notları',
  de: 'Sprechernotizen',
  fr: 'Notes de l’orateur',
  es: 'Notas del orador',
  it: 'Note del relatore',
  pt: 'Notas do apresentador',
  nl: 'Sprekersnotities',
  pl: 'Notatki prelegenta',
  id: 'Catatan pembicara',
};
