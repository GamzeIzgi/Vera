"use client";

// Shared helpers for the Vera web UI.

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

// Upload a file through the app's own /api/upload route.
export async function uploadFile(file: File): Promise<string> {
  const endpoints = ["/api/upload"];
  let lastError = "Yükleme başarısız";
  for (const url of endpoints) {
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(url, {
        method: "POST",
        body: form,
        credentials: "include",
      });
      if (res.status === 404) continue;
      if (res.status === 413) throw new Error("Dosya çok büyük");
      if (!res.ok) throw new Error(`Yükleme başarısız (${res.status})`);
      const data = await res.json();
      if (data?.url) return data.url as string;
      lastError = "Yükleme yanıtında dosya adresi yok";
    } catch (e) {
      lastError = e instanceof Error ? e.message : lastError;
    }
  }
  throw new Error(lastError);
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