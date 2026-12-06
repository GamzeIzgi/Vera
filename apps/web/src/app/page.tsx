"use client";

// Vera — Kütüphane: belge listesi, belge yükleme, son dinlemeler.

import Link from "next/link";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";
import {
  api,
  uploadFile,
  friendlyError,
  modeLabel,
  Shell,
  Card,
  type Doc,
  type NarrationListItem,
} from "@/components/vera/shared";
import {
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_MB,
} from "@/lib/uploads/document-limits";


function StatusBadge({ status }: { status: Doc["status"] }) {
  const map = {
    processing: ["İşleniyor", "text-[#F5B759]"],
    ready: ["Hazır", "text-[#3ECF8E]"],
    error: ["Hata", "text-[#FF5A6E]"],
  } as const;
  const [label, color] = map[status];
  return <span className={`shrink-0 text-[12px] font-semibold ${color}`}>{label}</span>;
}

export default function LibraryPage() {
  const { data: session, isPending } = authClient.useSession();
  const signedIn = !!session?.user;
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const docsQuery = useQuery({
    queryKey: ["documents"],
    queryFn: () =>
      api<{ documents: Doc[] }>("/api/documents").then((d) => d.documents),
    enabled: signedIn,
  });

  const narrationsQuery = useQuery({
    queryKey: ["narrations"],
    queryFn: () =>
      api<{ narrations: NarrationListItem[] }>("/api/narrations").then(
        (d) => d.narrations
      ),
    enabled: signedIn,
  });

  // Delete a document (with all its narrations) or a single narration.
  async function remove(
    kind: "documents" | "narrations",
    itemId: string,
    label: string
  ) {
    const msg =
      kind === "documents"
        ? `"${label}" belgesi ve bu belgenin tüm dinlemeleri silinsin mi?`
        : `"${label}" dinlemesi silinsin mi?`;
    if (!window.confirm(msg)) return;
    setError(null);
    try {
      await api(`/api/${kind}/${itemId}`, { method: "DELETE" });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["documents"] }),
        queryClient.invalidateQueries({ queryKey: ["narrations"] }),
      ]);
    } catch (e) {
      setError(friendlyError(e, "Silinemedi"));
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    const name = file.name.toLowerCase();
    const fileType = name.endsWith(".pdf")
      ? "pdf"
      : name.endsWith(".pptx")
      ? "pptx"
      : null;
    if (!fileType)
      return setError("Sadece PDF veya PPTX dosyası yükleyebilirsiniz.");
    if (file.size > MAX_DOCUMENT_BYTES)
      return setError(
        `Dosya çok büyük (${(file.size / 1024 / 1024).toFixed(1)} MB). En fazla ${MAX_DOCUMENT_MB} MB yükleyebilirsiniz.`
      );

    let step: "upload" | "extract" = "upload";
    try {
      setBusy("Dosya yükleniyor…");
      const fileUrl = await uploadFile(file);
      step = "extract";
      setBusy("Metin çıkarılıyor…");
      const doc = await api<{
        id: string;
        status: string;
        error: string | null;
      }>("/api/documents", {
        method: "POST",
        body: JSON.stringify({
          fileUrl,
          fileType,
          title: file.name.replace(/\.[^.]+$/, ""),
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      if (doc.status === "ready") window.location.href = `/belge/${doc.id}`;
      else setError(doc.error || "Belge işlenemedi.");
    } catch (e) {
      setError(
        friendlyError(
          e,
          step === "upload"
            ? "Dosya yüklenemedi"
            : "Dosya yüklendi ama metni çıkarılamadı"
        )
      );
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  if (isPending) return <Shell>{null}</Shell>;

  if (!signedIn) {
    return (
      <Shell>
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <h1 className="text-[34px] font-extrabold">Vera</h1>
          <p className="max-w-[380px] text-[15px] text-[#8A94A6]">
            PDF ve PowerPoint belgelerinizi yolda dinleyin: aynen okusun,
            anlatsın ya da 5 dakikada özetlesin.
          </p>
          <div className="mt-2 flex gap-3">
            <a
              href="/account/signin?callbackUrl=/"
              className="rounded-2xl bg-[#4F8CFF] px-8 py-3 text-[16px] font-bold text-white"
            >
              Giriş yap
            </a>
            <a
              href="/account/signup?callbackUrl=/"
              className="rounded-2xl bg-[#1E2836] px-8 py-3 text-[16px] font-bold"
            >
              Kayıt ol
            </a>
          </div>
        </div>
      </Shell>
    );
  }

  const docs = docsQuery.data || [];
  const narrations = narrationsQuery.data || [];

  return (
    <Shell>
      <h1 className="text-[28px] font-extrabold">Kütüphane</h1>
      <p className="mt-1 text-[14px] text-[#8A94A6]">
        PDF ve PowerPoint belgelerinizi dinleyin.
      </p>

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        className="hidden"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <button
        onClick={() => inputRef.current?.click()}
        disabled={!!busy}
        className="mt-5 w-full rounded-2xl bg-[#4F8CFF] py-4 text-[17px] font-bold text-white disabled:opacity-60"
      >
        {busy || "+ Belge ekle"}
      </button>
      <p className="mt-2 text-center text-[12px] text-[#8A94A6]">
        PDF veya PowerPoint (.pptx) · en fazla {MAX_DOCUMENT_MB} MB
      </p>

      {error && (
        <div className="mt-3 rounded-xl bg-[#3A1D24] p-3 text-[14px] text-[#FF5A6E]">
          {error}
        </div>
      )}

      {narrations.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-[16px] font-bold text-[#8A94A6]">
            Son dinlemeler
          </h2>
          <div className="flex flex-col gap-2">
            {narrations.slice(0, 5).map((n) => (
              <Link key={n.id} href={`/dinle/${n.id}`}>
                <Card className="flex items-center gap-3 py-4 hover:bg-[#1E2836]">
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">
                      {n.document_title}
                    </div>
                    <div className="text-[13px] text-[#8A94A6]">
                      {modeLabel(n.mode, n.style)} · {Number(n.ready_count)}/
                      {Number(n.total_count)} bölüm hazır
                    </div>
                  </div>
                  <button
                    title="Dinlemeyi sil"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void remove("narrations", n.id, n.document_title);
                    }}
                    className="shrink-0 rounded-lg px-2 py-1 text-[13px] text-[#8A94A6] hover:bg-[#3A1D24] hover:text-[#FF5A6E]"
                  >
                    Sil
                  </button>
                  <span className="shrink-0 text-[#4F8CFF]">▶</span>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-[16px] font-bold text-[#8A94A6]">Belgeler</h2>
        {docsQuery.isLoading ? (
          <p className="text-[#8A94A6]">Yükleniyor…</p>
        ) : docsQuery.isError ? (
          <p className="text-[#FF5A6E]">{(docsQuery.error as Error).message}</p>
        ) : docs.length === 0 ? (
          <p className="py-10 text-center text-[#8A94A6]">
            Henüz belge yok. Yukarıdaki düğmeyle ilk belgenizi ekleyin.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {docs.map((d) => {
              const body = (
                <Card
                  className={
                    d.status === "ready" ? "hover:bg-[#1E2836]" : "opacity-70"
                  }
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#1E2836] text-[12px] font-bold ${
                        d.file_type === "pdf"
                          ? "text-[#4F8CFF]"
                          : "text-[#F5B759]"
                      }`}
                    >
                      {d.file_type.toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 font-bold [overflow-wrap:anywhere]">
                        {d.title}
                      </div>
                      <div className="text-[13px] text-[#8A94A6]">
                        {d.page_count} sayfa
                        {Number(d.section_count) > 0
                          ? ` · ${Number(d.section_count)} bölüm`
                          : ""}
                      </div>
                    </div>
                    <StatusBadge status={d.status} />
                    <button
                      title="Belgeyi sil"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void remove("documents", d.id, d.title);
                      }}
                      className="shrink-0 rounded-lg px-2 py-1 text-[13px] text-[#8A94A6] hover:bg-[#3A1D24] hover:text-[#FF5A6E]"
                    >
                      Sil
                    </button>
                  </div>
                  {d.status === "error" && d.error_message && (
                    <div className="mt-2 text-[12px] text-[#FF5A6E] [overflow-wrap:anywhere]">
                      {d.error_message}
                    </div>
                  )}
                </Card>
              );
              return d.status === "ready" ? (
                <Link key={d.id} href={`/belge/${d.id}`}>
                  {body}
                </Link>
              ) : (
                <div key={d.id}>{body}</div>
              );
            })}
          </div>
        )}
      </section>
    </Shell>
  );
}