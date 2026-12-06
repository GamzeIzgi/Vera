"use client";

// Shared helpers for the Vera web UI.

import { MAX_DOCUMENT_MB, MAX_PROXY_UPLOAD_BYTES } from "@/lib/uploads/document-limits";
import Link from "next/link";
import type { ReactNode } from "react";
import { authClient } from "@/lib/auth-client";

export type Mode = "read" | "explain" | "abstract";

export interface Doc {
  id: string;
  title: string;
  file_type: "pdf" | "pptx";
  page_count: number;
  status: "processing" | "ready" | "error";
  error_message: string | null;
  section_count: number | string;
}

export interface NarrationListItem {
  id: string;
  mode: Mode;
  style: "single" | "podcast" | null;
  status: "generating" | "ready" | "error";
  document_title: string;
  ready_count: number | string;
  total_count: number | string;
  created_at: string;
}

export const MODE_INFO: Record<
  Mode,
  { name: string; tr: string; desc: string }
> = {
  read: {
    name: "Read",
    tr: "Aynen oku",
    desc: "Metni kelimesi kelimesine okur.",
  },
  explain: {
    name: "Explain",
    tr: "Anlat",
    desc: "Belgeyi bölüm bölüm, sade bir dille anlatır.",
  },
  abstract: {
    name: "Abstract",
    tr: "Kısa özet",
    desc: "Belgenin uzunluğuna göre kısa bir brifing (en fazla ~5 dk): ana mesaj, önemli noktalar, rakamlar.",
  },
};

export function modeLabel(mode: Mode, style: string | null): string {
  if (mode === "explain")
    return `Explain · ${style === "podcast" ? "Podcast" : "Tek anlatıcı"}`;
  return `${MODE_INFO[mode].name} · ${MODE_INFO[mode].tr}`;
}

// Turn low-level failures into short, specific Turkish messages.
export function friendlyError(e: unknown, fallback: string): string {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  if (!msg) return fallback;
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg))
    return "İnternet bağlantısı kesildi gibi görünüyor. Bağlantınızı kontrol edip tekrar deneyin.";
  if (/^unauthorized$/i.test(msg) || /\(401\)/.test(msg))
    return "Oturumunuz kapanmış. Lütfen tekrar giriş yapın.";
  if (/\((502|503|504|524)\)/.test(msg) || /timed? ?out|zaman aşımı/i.test(msg))
    return "Sunucu zamanında yanıt vermedi. Biraz bekleyip tekrar deneyin; sürerse daha küçük bir dosya deneyin.";
  if (/\(500\)/.test(msg)) return `${fallback} (sunucu hatası). Tekrar deneyin.`;
  return msg;
}

// fetch JSON from our own API; throws with the server's Turkish error message.
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(
      (data as { error?: string }).error || `Hata (${res.status})`
    );
  return data as T;
}

// Upload a document. First straight to storage (R2) with a presigned URL, so
// big files work; small files can fall back to the app's /api/upload route.
export async function uploadFile(file: File): Promise<string> {
  let directError: string | null = null;
  try {
    const presign = await fetch("/api/upload/presign", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: file.name, size: file.size }),
    });
    const data = (await presign.json().catch(() => ({}))) as {
      uploadUrl?: string;
      fileUrl?: string;
      error?: string;
    };
    // Size/type/session problems: stop here with the server's message.
    if ([400, 401, 413].includes(presign.status))
      throw Object.assign(new Error(data.error || "Dosya yüklenemedi."), { final: true });
    if (presign.ok && data.uploadUrl && data.fileUrl) {
      const put = await fetch(data.uploadUrl, { method: "PUT", body: file });
      if (put.ok) return data.fileUrl;
      directError = `Depolama yüklemeyi reddetti (${put.status}).`;
    } else {
      directError = data.error || `Hata (${presign.status})`;
    }
  } catch (e) {
    if ((e as { final?: boolean }).final) throw e;
    directError = e instanceof Error ? e.message : String(e);
  }

  // Fallback: through the app (only small files fit).
  if (file.size > MAX_PROXY_UPLOAD_BYTES) {
    console.error("Direct upload failed:", directError);
    throw new Error(
      `Dosya depolamaya gönderilemedi. ${friendlyError(
        new Error(directError || ""),
        "Bağlantınızı kontrol edip tekrar deneyin."
      )}`
    );
  }
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/upload", {
    method: "POST",
    body: form,
    credentials: "include",
  });
  if (res.status === 413)
    throw new Error(`Dosya çok büyük. En fazla ${MAX_DOCUMENT_MB} MB yükleyebilirsiniz.`);
  if (!res.ok) throw new Error(`Dosya sunucuya gönderilemedi (${res.status}).`);
  const data = await res.json();
  if (data?.url) return data.url as string;
  throw new Error("Dosya gönderildi ama adresi alınamadı. Tekrar deneyin.");
}

export function fmtTime(sec: number | null | undefined): string {
  if (sec == null || !isFinite(sec)) return "–:––";
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Shell({
  children,
  back,
}: {
  children: ReactNode;
  back?: string;
}) {
  const { data: session } = authClient.useSession();
  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F2F5F7]">
      <header className="mx-auto flex max-w-[760px] items-center gap-3 px-5 py-4">
        {back ? (
          <Link
            href={back}
            className="rounded-lg px-2 py-1 text-[#8A94A6] hover:text-white"
          >
            ← Geri
          </Link>
        ) : null}
        <Link href="/" className="text-[22px] font-extrabold tracking-tight">
          Vera
        </Link>
        <div className="flex-1" />
        {session?.user ? (
          <button
            onClick={async () => {
              await authClient.signOut();
              window.location.href = "/";
            }}
            className="text-[13px] text-[#8A94A6] hover:text-white"
          >
            Çıkış yap
          </button>
        ) : null}
      </header>
      <main className="mx-auto max-w-[760px] px-5 pb-16">{children}</main>
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl bg-[#151C26] p-5 ${className}`}>
      {children}
    </div>
  );
}