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
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const docQuery = useQuery({
    queryKey: ["document", id],
    queryFn: () => api<DocDetail>(`/api/documents/${id}`),
    enabled: !!id,
  });

  async function start() {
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
          language,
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
          <h1 className="text-[24px] font-extrabold">{doc.title}</h1>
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