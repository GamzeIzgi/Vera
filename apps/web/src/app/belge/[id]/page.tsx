"use client";

// Vera — Mode screen: Read / Explain / Abstract + settings, "Listen now".

import { useParams } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  api,
  MODE_INFO,
  Shell,
  Card,
  UsageNote,
  useUsage,
  friendlyError,
  type Mode,
} from "@/components/vera/shared";
import { t, useT } from "@/i18n/client";

// Languages Vera reads and speaks (same list as the server, api/utils/lang.ts).
const LANGS = [
  ["en", "English"],
  ["tr", "Turkish"],
  ["de", "German"],
  ["fr", "French"],
  ["es", "Spanish"],
  ["it", "Italian"],
  ["pt", "Portuguese"],
  ["nl", "Dutch"],
  ["pl", "Polish"],
  ["id", "Indonesian"],
] as const;
type LangCode = (typeof LANGS)[number][0];
const langName = (code: string | null | undefined) =>
  LANGS.find(([c]) => c === code)?.[1] ?? "";

interface DocDetail {
  document: {
    id: string;
    title: string;
    file_type: string;
    page_count: number;
    status: string;
    image_count?: number;
    page_selectable?: boolean;
    language?: LangCode | null;
    parts?: { n: number; title: string }[];
  };
  sections: { id: string; idx: number; title: string; word_count: number }[];
}

function Choice({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 rounded-xl border-2 px-3 py-3 text-[14px] font-semibold ${
        selected
          ? "border-[#85CED1] bg-[var(--c-accent-soft)] text-[var(--c-text)]"
          : "border-transparent bg-[var(--c-surface2)] text-[var(--c-muted)]"
      }`}
    >
      {children}
    </button>
  );
}

// "1-3, 5" → sorted page numbers, or an error message (same rules as the server).
function parsePages(
  spec: string,
  max: number
): { pages: number[] | null; error: string | null } {
  const parts = spec
    .replace(/[–—]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .split(/[,;\s]+/)
    .filter(Boolean);
  if (parts.length === 0)
    return { pages: null, error: t("Enter page numbers, e.g. 1-3, 5") };
  const set = new Set<number>();
  for (const part of parts) {
    const m = part.match(/^(\d+)-(\d+)$/) || part.match(/^(\d+)$/);
    if (!m) return { pages: null, error: t('Invalid: "{part}"', { part }) };
    const a = Number(m[1]);
    const b = m[2] !== undefined ? Number(m[2]) : a;
    const [from, to] = a <= b ? [a, b] : [b, a];
    if (from < 1 || to > max)
      return { pages: null, error: t("Pages must be between 1 and {max}", { max }) };
    for (let p = from; p <= to; p++) set.add(p);
  }
  return { pages: [...set].sort((x, y) => x - y), error: null };
}

// [1,2,3,5] → "1-3, 5"
function formatPages(pages: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    out.push(i === j ? `${pages[i]}` : `${pages[i]}-${pages[j]}`);
    i = j;
  }
  return out.join(", ");
}

export default function ModePage() {
  const { id } = useParams<{ id: string }>();
  const { t, tn } = useT();
  const [mode, setMode] = useState<Mode>("explain");
  const [style, setStyle] = useState<"single" | "podcast">("single");
  const [podcastNote, setPodcastNote] = useState(false);
  const usage = useUsage().data;
  const podcastAllowed = usage ? usage.podcast : true;
  const noAllowance = usage ? usage.remainingSeconds !== null && usage.remainingSeconds <= 0 : false;
  const [length, setLength] = useState<"short" | "normal" | "full">("normal");
  // "auto" = the document's own language. Read in another language = translated.
  const [language, setLanguage] = useState<"auto" | LangCode>("auto");
  // "Describe images": per-mode default (Read off, Explain on) until the user changes it.
  const [imagesChoice, setImagesChoice] = useState<
    Partial<Record<Mode, boolean>>
  >({});
  const describeImages = imagesChoice[mode] ?? mode === "explain";
  // Page selection: all pages, or a list like "1-3, 5"
  const [pageMode, setPageMode] = useState<"all" | "some">("all");
  const [pageSpec, setPageSpec] = useState("");
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const docQuery = useQuery({
    queryKey: ["document", id],
    queryFn: () => api<DocDetail>(`/api/documents/${id}`),
    enabled: !!id,
  });

  const maxPage = docQuery.data?.document.page_count || 1;
  const pageCheck =
    pageMode === "some"
      ? parsePages(pageSpec, maxPage)
      : { pages: null, error: null };
  const pageHintIsError = Boolean(pageSpec && pageCheck.error);
  let pageHint = t("A single page (5), a range (1-3) or both (1-3, 5).");
  if (pageHintIsError) pageHint = pageCheck.error || "";
  else if (pageCheck.pages) pageHint = tn("{n} page selected", "{n} pages selected", pageCheck.pages.length);

  async function start() {
    if (pageMode === "some" && pageCheck.error) {
      setError(
        !paged && !pageSpec ? t("Choose at least one section.") : pageCheck.error
      );
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const res = await api<{ id: string }>("/api/narrations", {
        method: "POST",
        body: JSON.stringify({
          documentId: id,
          mode,
          style: mode === "explain" ? style : null,
          length: mode === "explain" ? length : null,
          describeImages: mode === "abstract" ? true : describeImages,
          pages: pageMode === "some" ? pageSpec : null,
          language,
        }),
      });
      window.location.href = `/dinle/${res.id}`;
    } catch (e) {
      setError(friendlyError(e, t("Could not start.")));
      setStarting(false);
    }
  }

  const doc = docQuery.data?.document;
  const sections = docQuery.data?.sections || [];
  // PDF/PPTX have pages; Word, text and web documents have numbered sections.
  const paged = doc ? ["pdf", "pptx", "images"].includes(doc.file_type) : true;

  return (
    <Shell back="/library">
      {docQuery.isLoading && <p className="text-[var(--c-muted)]">{t("Loading…")}</p>}
      {docQuery.isError && (
        <p className="text-[var(--c-danger)]">{friendlyError(docQuery.error, t("Something went wrong."))}</p>
      )}
      {doc && (
        <>
          <h1 className="text-[24px] font-extrabold [overflow-wrap:anywhere]">{doc.title}</h1>
          <p className="mt-1 text-[13px] text-[var(--c-muted)]">
            {doc.file_type === "web"
              ? t("Web page")
              : doc.file_type === "images"
              ? t("Photos")
              : doc.file_type.toUpperCase()}{" "}
            ·{" "}
            {paged
              ? tn("{n} page", "{n} pages", doc.page_count)
              : tn("{n} section", "{n} sections", doc.page_count)}
            {doc.language ? ` · ${t(langName(doc.language))}` : ""}
          </p>

          <h2 className="mt-7 mb-3 text-[16px] font-bold text-[var(--c-muted)]">
            {t("How would you like to listen?")}
          </h2>
          <div className="flex flex-col gap-3">
            {(Object.keys(MODE_INFO) as Mode[]).map((m) => (
              <button key={m} onClick={() => setMode(m)} className="text-left">
                <Card
                  className={`border-2 ${
                    mode === m
                      ? "border-[#85CED1] bg-[var(--c-accent-soft)]"
                      : "border-transparent"
                  }`}
                >
                  <div className="text-[20px] font-extrabold">
                    {t(MODE_INFO[m].name)}
                  </div>
                  <div className="text-[14px] text-[var(--c-muted)]">
                    {t(MODE_INFO[m].desc)}
                  </div>
                </Card>
              </button>
            ))}
          </div>

          {mode === "explain" && (
            <>
              <h3 className="mt-6 mb-2 text-[14px] font-bold text-[var(--c-muted)]">
                {t("Style")}
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={style === "single"}
                  onClick={() => setStyle("single")}
                >
                  {t("Single narrator")}
                </Choice>
                <Choice
                  selected={style === "podcast"}
                  onClick={() => (podcastAllowed ? setStyle("podcast") : setPodcastNote(true))}
                >
                  {t("Podcast (two hosts)")}{podcastAllowed ? "" : " · Plus"}
                </Choice>
              </div>
              {!podcastAllowed && podcastNote && (
                <p className="mt-2 text-[12px] text-[var(--c-muted)]">
                  {t("The two-host podcast is part of the trial week and the Plus and Pro plans.")}
                </p>
              )}
              <h3 className="mt-5 mb-2 text-[14px] font-bold text-[var(--c-muted)]">
                {t("Length")}
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={length === "short"}
                  onClick={() => setLength("short")}
                >
                  {t("Short")}
                </Choice>
                <Choice
                  selected={length === "normal"}
                  onClick={() => setLength("normal")}
                >
                  {t("Normal")}
                </Choice>
                <Choice
                  selected={length === "full"}
                  onClick={() => setLength("full")}
                >
                  {t("Full")}
                </Choice>
              </div>
            </>
          )}

          {doc.page_selectable && maxPage > 1 && (
            <>
              <h3 className="mt-5 mb-2 text-[14px] font-bold text-[var(--c-muted)]">
                {paged ? t("Pages") : t("Sections")}{" "}
                <span className="font-normal">({maxPage})</span>
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={pageMode === "all"}
                  onClick={() => {
                    setPageMode("all");
                    setError(null);
                  }}
                >
                  {t("All")}
                </Choice>
                <Choice
                  selected={pageMode === "some"}
                  onClick={() => setPageMode("some")}
                >
                  {paged ? t("Selected pages") : t("Selected sections")}
                </Choice>
              </div>
              {pageMode === "some" && !paged && doc.parts && (
                <div className="mt-2 flex max-h-[320px] flex-col gap-1 overflow-y-auto rounded-xl bg-[var(--c-surface)] p-2">
                  {doc.parts.map((p) => {
                    const on = (pageCheck.pages ?? []).includes(p.n);
                    return (
                      <label
                        key={p.n}
                        className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-[var(--c-surface2)]"
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => {
                            const set = new Set(pageCheck.pages ?? []);
                            if (on) set.delete(p.n);
                            else set.add(p.n);
                            setPageSpec(formatPages([...set].sort((a, b) => a - b)));
                            setError(null);
                          }}
                          className="mt-1 h-4 w-4 shrink-0 accent-[#85CED1]"
                        />
                        <span className="min-w-0 text-[14px] [overflow-wrap:anywhere]">
                          <span className="text-[var(--c-muted)]">{p.n}. </span>
                          {p.title}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {pageMode === "some" && !paged && doc.parts && (
                <p className={`mt-1 text-[12px] ${pageSpec ? "text-[var(--c-muted)]" : "text-[var(--c-danger)]"}`}>
                  {pageCheck.pages
                    ? tn("{n} section selected", "{n} sections selected", pageCheck.pages.length)
                    : t("Choose at least one section.")}
                </p>
              )}
              {pageMode === "some" && (paged || !doc.parts) && (
                <div className="mt-2">
                  <input
                    value={pageSpec}
                    onChange={(e) => {
                      setPageSpec(e.target.value);
                      setError(null);
                    }}
                    type="text"
                    inputMode="text"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    placeholder="1-3, 5, 8"
                    className="w-full rounded-xl border-2 border-[var(--c-line)] bg-[var(--c-surface)] px-4 py-3 text-[16px] text-[var(--c-text)] outline-none focus:border-[#85CED1]"
                  />
                  <p
                    className={`mt-1 text-[12px] ${
                      pageHintIsError ? "text-[var(--c-danger)]" : "text-[var(--c-muted)]"
                    }`}
                  >
                    {pageHint}
                  </p>
                </div>
              )}
            </>
          )}

          {(doc.image_count ?? 0) > 0 && mode !== "abstract" && (
            <>
              <h3 className="mt-5 mb-2 text-[14px] font-bold text-[var(--c-muted)]">
                {t("Describe images")}{" "}
                <span className="font-normal">
                  (
                  {doc.file_type === "pdf"
                    ? tn("{n} page image", "{n} page images", doc.image_count ?? 0)
                    : tn("{n} image/chart", "{n} images/charts", doc.image_count ?? 0)}
                  )
                </span>
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={describeImages}
                  onClick={() =>
                    setImagesChoice((c) => ({ ...c, [mode]: true }))
                  }
                >
                  {t("On")}
                </Choice>
                <Choice
                  selected={!describeImages}
                  onClick={() =>
                    setImagesChoice((c) => ({ ...c, [mode]: false }))
                  }
                >
                  {t("Off")}
                </Choice>
              </div>
              <p className="mt-2 text-[12px] text-[var(--c-muted)]">
                {t("Charts, diagrams and photos are briefly described aloud. The first listen takes a few extra seconds to prepare.")}
              </p>
            </>
          )}

          <h3 className="mt-5 mb-2 text-[14px] font-bold text-[var(--c-muted)]">
            {mode === "read" ? t("Read in") : t("Listening language")}
          </h3>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as "auto" | LangCode)}
            className="w-full rounded-xl border-2 border-[var(--c-line)] bg-[var(--c-surface)] px-4 py-3 text-[16px] text-[var(--c-text)] outline-none focus:border-[#85CED1]"
          >
            <option value="auto">
              {doc.language
                ? t("Document language ({language})", { language: t(langName(doc.language)) })
                : t("Document language")}
            </option>
            {LANGS.filter(([code]) => code !== doc.language).map(([code, name]) => (
              <option key={code} value={code}>
                {t(name)}
              </option>
            ))}
          </select>
          {mode === "read" && language !== "auto" && (
            <p className="mt-2 text-[12px] text-[var(--c-muted)]">
              {t("The text is translated into {language} and then read aloud. Preparing takes a little longer.", {
                language: t(langName(language)),
              })}
            </p>
          )}

          {error && (
            <div className="mt-4 rounded-xl bg-[var(--c-danger-soft)] p-3 text-[14px] text-[var(--c-danger)]">
              {error}
            </div>
          )}

          {(doc.file_type === "pptx" || doc.file_type === "docx") && (
            <div className="mt-7 rounded-xl bg-[var(--c-accent-soft)] p-4">
              <div className="text-[14px] font-bold">
                {doc.file_type === "pptx" ? t("Want to see your slides too?") : t("Want to see the pages too?")}
              </div>
              <p className="mt-1 text-[13px] text-[var(--c-muted)]">
                {t("Pages are shown while you listen for PDFs and photos. Save this file as a PDF and add it again to see them here.")}
              </p>
            </div>
          )}

          <UsageNote className="mt-7" />
          <button
            onClick={() => void start()}
            disabled={starting || noAllowance}
            className="mt-3 w-full rounded-2xl bg-[#85CED1] py-4 text-[18px] font-bold text-[#0B0F14] disabled:opacity-60"
          >
            {starting ? t("Starting…") : `▶ ${t("Listen now")}`}
          </button>
        </>
      )}
    </Shell>
  );
}