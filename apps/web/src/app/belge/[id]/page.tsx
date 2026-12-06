"use client";

// Vera — Mod seçimi: Read / Explain / Abstract + ayarlar, "Hemen dinle".

import { useParams } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  api,
  MODE_INFO,
  Shell,
  Card,
  type Mode,
} from "@/components/vera/shared";

interface DocDetail {
  document: {
    id: string;
    title: string;
    file_type: string;
    page_count: number;
    status: string;
    image_count?: number;
    page_selectable?: boolean;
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
          ? "border-[#4F8CFF] bg-[#22334D] text-white"
          : "border-transparent bg-[#1E2836] text-[#8A94A6]"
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
    return { pages: null, error: "Sayfa numarası yazın, örn. 1-3, 5" };
  const set = new Set<number>();
  for (const part of parts) {
    const m = part.match(/^(\d+)-(\d+)$/) || part.match(/^(\d+)$/);
    if (!m) return { pages: null, error: `Geçersiz: "${part}"` };
    const a = Number(m[1]);
    const b = m[2] !== undefined ? Number(m[2]) : a;
    const [from, to] = a <= b ? [a, b] : [b, a];
    if (from < 1 || to > max)
      return { pages: null, error: `Sayfa 1 ile ${max} arasında olmalı` };
    for (let p = from; p <= to; p++) set.add(p);
  }
  return { pages: [...set].sort((x, y) => x - y), error: null };
}

export default function ModePage() {
  const { id } = useParams<{ id: string }>();
  const [mode, setMode] = useState<Mode>("explain");
  const [style, setStyle] = useState<"single" | "podcast">("single");
  const [length, setLength] = useState<"short" | "normal" | "full">("normal");
  const [language, setLanguage] = useState<"tr" | "en">("tr");
  // "Görselleri anlat": per-mode default (Read off, Explain on) until the user changes it.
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
  let pageHint = "Tek sayfa (5), aralık (1-3) veya ikisi birden (1-3, 5).";
  if (pageHintIsError) pageHint = pageCheck.error || "";
  else if (pageCheck.pages) pageHint = `${pageCheck.pages.length} sayfa seçildi`;

  async function start() {
    if (pageMode === "some" && pageCheck.error) {
      setError(pageCheck.error);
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
          // Read speaks the document in its own language; the voice setting is not used.
          language: mode === "read" ? "tr" : language,
        }),
      });
      window.location.href = `/dinle/${res.id}`;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Anlatım başlatılamadı.");
      setStarting(false);
    }
  }

  const doc = docQuery.data?.document;
  const sections = docQuery.data?.sections || [];

  return (
    <Shell back="/">
      {docQuery.isLoading && <p className="text-[#8A94A6]">Yükleniyor…</p>}
      {docQuery.isError && (
        <p className="text-[#FF5A6E]">{(docQuery.error as Error).message}</p>
      )}
      {doc && (
        <>
          <h1 className="text-[24px] font-extrabold [overflow-wrap:anywhere]">{doc.title}</h1>
          <p className="mt-1 text-[13px] text-[#8A94A6]">
            {doc.file_type.toUpperCase()} · {doc.page_count} sayfa ·{" "}
            {sections.length} bölüm
          </p>

          <h2 className="mt-7 mb-3 text-[16px] font-bold text-[#8A94A6]">
            Nasıl dinlemek istersiniz?
          </h2>
          <div className="flex flex-col gap-3">
            {(Object.keys(MODE_INFO) as Mode[]).map((m) => (
              <button key={m} onClick={() => setMode(m)} className="text-left">
                <Card
                  className={`border-2 ${
                    mode === m
                      ? "border-[#4F8CFF] bg-[#22334D]"
                      : "border-transparent"
                  }`}
                >
                  <div className="text-[20px] font-extrabold">
                    {MODE_INFO[m].name}
                  </div>
                  <div className="text-[14px] text-[#8A94A6]">
                    {MODE_INFO[m].tr} — {MODE_INFO[m].desc}
                  </div>
                </Card>
              </button>
            ))}
          </div>

          {mode === "explain" && (
            <>
              <h3 className="mt-6 mb-2 text-[14px] font-bold text-[#8A94A6]">
                Anlatım biçimi
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={style === "single"}
                  onClick={() => setStyle("single")}
                >
                  Tek anlatıcı
                </Choice>
                <Choice
                  selected={style === "podcast"}
                  onClick={() => setStyle("podcast")}
                >
                  Podcast (iki sunucu)
                </Choice>
              </div>
              <h3 className="mt-5 mb-2 text-[14px] font-bold text-[#8A94A6]">
                Uzunluk
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={length === "short"}
                  onClick={() => setLength("short")}
                >
                  Kısa
                </Choice>
                <Choice
                  selected={length === "normal"}
                  onClick={() => setLength("normal")}
                >
                  Normal
                </Choice>
                <Choice
                  selected={length === "full"}
                  onClick={() => setLength("full")}
                >
                  Tam
                </Choice>
              </div>
            </>
          )}

          {doc.page_selectable && maxPage > 1 && (
            <>
              <h3 className="mt-5 mb-2 text-[14px] font-bold text-[#8A94A6]">
                Sayfalar <span className="font-normal">({maxPage} sayfa)</span>
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={pageMode === "all"}
                  onClick={() => {
                    setPageMode("all");
                    setError(null);
                  }}
                >
                  Tümü
                </Choice>
                <Choice
                  selected={pageMode === "some"}
                  onClick={() => setPageMode("some")}
                >
                  Seçili sayfalar
                </Choice>
              </div>
              {pageMode === "some" && (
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
                    placeholder="örn. 1-3, 5, 8"
                    className="w-full rounded-xl border-2 border-[#2E3A4D] bg-[#151C26] px-4 py-3 text-[16px] text-white outline-none focus:border-[#4F8CFF]"
                  />
                  <p
                    className={`mt-1 text-[12px] ${
                      pageHintIsError ? "text-[#FF5A6E]" : "text-[#8A94A6]"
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
              <h3 className="mt-5 mb-2 text-[14px] font-bold text-[#8A94A6]">
                Görselleri anlat{" "}
                <span className="font-normal">
                  ({doc.image_count}{" "}
                  {doc.file_type === "pdf" ? "sayfa görseli" : "görsel/grafik"})
                </span>
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={describeImages}
                  onClick={() =>
                    setImagesChoice((c) => ({ ...c, [mode]: true }))
                  }
                >
                  Anlat
                </Choice>
                <Choice
                  selected={!describeImages}
                  onClick={() =>
                    setImagesChoice((c) => ({ ...c, [mode]: false }))
                  }
                >
                  Anlatma
                </Choice>
              </div>
              <p className="mt-2 text-[12px] text-[#8A94A6]">
                Grafik, şema ve fotoğraflar kısaca sesli anlatılır. İlk
                dinlemede birkaç saniye ek hazırlık gerekir.
              </p>
            </>
          )}

          {mode !== "read" && (
            <>
              <h3 className="mt-5 mb-2 text-[14px] font-bold text-[#8A94A6]">
                Ses dili
              </h3>
              <div className="flex gap-2">
                <Choice
                  selected={language === "tr"}
                  onClick={() => setLanguage("tr")}
                >
                  Türkçe
                </Choice>
                <Choice
                  selected={language === "en"}
                  onClick={() => setLanguage("en")}
                >
                  English
                </Choice>
              </div>
            </>
          )}
          {mode === "read" && (
            <p className="mt-5 text-[12px] text-[#8A94A6]">
              Read, belgeyi kendi dilinde okur (Almanca belge Almanca okunur).
            </p>
          )}

          {error && (
            <div className="mt-4 rounded-xl bg-[#3A1D24] p-3 text-[14px] text-[#FF5A6E]">
              {error}
            </div>
          )}

          <button
            onClick={() => void start()}
            disabled={starting}
            className="mt-7 w-full rounded-2xl bg-[#4F8CFF] py-4 text-[18px] font-bold text-white disabled:opacity-60"
          >
            {starting ? "Başlatılıyor…" : "▶ Hemen dinle"}
          </button>
        </>
      )}
    </Shell>
  );
}