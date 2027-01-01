"use client";

// Shared helpers for the Vera web UI.

import { MAX_DOCUMENT_MB, MAX_PROXY_UPLOAD_BYTES } from "@/lib/uploads/document-limits";
import Link from "next/link";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";
import { LogoMark } from "@/components/landing/Logo";
import { ThemeToggle } from "@/components/landing/ThemeToggle";
import { LangSelect, language, locale, t, tServer, useT } from "@/i18n/client";

export type Mode = "read" | "explain" | "abstract";

export interface Doc {
  id: string;
  title: string;
  file_type: string; // pdf, pptx, docx, txt, md, rtf, web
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
    tr: "Word for word",
    desc: "Reads the text exactly as written.",
  },
  explain: {
    name: "Explain",
    tr: "Explained",
    desc: "Walks you through the document part by part in plain language.",
  },
  abstract: {
    name: "Abstract",
    tr: "Summary",
    desc: "A short briefing sized to the document (up to ~5 min): main message, key points, numbers.",
  },
};

// In the other languages a listen is named with nouns ("Erklärung · Podcast").
export function modeLabel(mode: Mode, style: string | null): string {
  const english = language() === "en";
  const kind =
    mode !== "explain" ? t(MODE_INFO[mode].tr) : style === "podcast" ? t("Podcast") : t("Single narrator");
  const noun = { read: "Reading", explain: "Explanation", abstract: "Summary" }[mode];
  const name = english ? MODE_INFO[mode].name : t(noun);
  return name === kind ? name : `${name} · ${kind}`;
}

// Turn low-level failures into short, specific messages in the visitor's language.
// `fallback` comes already translated.
export function friendlyError(e: unknown, fallback: string): string {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  if (!msg) return fallback;
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(msg))
    return t("No connection. Check your internet and try again.");
  if (/^unauthorized$/i.test(msg) || /\(401\)/.test(msg))
    return t("Your session has expired. Please sign in again.");
  if (/\((502|503|504|524)\)/.test(msg) || /timed? ?out/i.test(msg))
    return t("The server did not respond in time. Wait a moment and try again; if it keeps happening, try a smaller file.");
  if (/\(500\)/.test(msg)) return `${fallback.replace(/[.\s]+$/, "")}. ${t("Please try again.")}`;
  return tServer(msg);
}

// fetch JSON from our own API; throws with the server's message (English; tServer translates it).
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(
      (data as { error?: string }).error || `Error (${res.status})`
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
      throw Object.assign(new Error(data.error ? tServer(data.error) : t("The file could not be uploaded.")), { final: true });
    if (presign.ok && data.uploadUrl && data.fileUrl) {
      const put = await fetch(data.uploadUrl, { method: "PUT", body: file });
      if (put.ok) return data.fileUrl;
      directError = `Storage rejected the upload (${put.status}).`;
    } else {
      directError = data.error || `Error (${presign.status})`;
    }
  } catch (e) {
    if ((e as { final?: boolean }).final) throw e;
    directError = e instanceof Error ? e.message : String(e);
  }

  // Fallback: through the app (only small files fit).
  if (file.size > MAX_PROXY_UPLOAD_BYTES) {
    console.error("Direct upload failed:", directError);
    throw new Error(
      t("The file could not be sent to storage. Check your connection and try again.")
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
    throw new Error(t("The file is too large. The maximum is {mb} MB.", { mb: MAX_DOCUMENT_MB }));
  if (!res.ok) throw new Error(`${t("The file could not be uploaded.")} (HTTP ${res.status})`);
  const data = await res.json();
  if (data?.url) return data.url as string;
  throw new Error(`${t("The file could not be uploaded.")} ${t("Please try again.")}`);
}

// Document types: badge text and colour; paged = real pages/slides (others have parts).
export const FILE_TYPE_INFO: Record<string, { label: string; color: string; paged: boolean }> = {
  pdf: { label: "PDF", color: "text-[var(--c-accent-text)]", paged: true },
  pptx: { label: "PPTX", color: "text-[var(--c-warn)]", paged: true },
  docx: { label: "DOCX", color: "text-[#6FA8FF]", paged: false },
  txt: { label: "TXT", color: "text-[var(--c-muted)]", paged: false },
  md: { label: "MD", color: "text-[var(--c-muted)]", paged: false },
  rtf: { label: "RTF", color: "text-[var(--c-muted)]", paged: false },
  web: { label: "WEB", color: "text-[var(--c-ok)]", paged: false },
  images: { label: "PHOTO", color: "text-[var(--c-warn)]", paged: true },
};
export const fileTypeInfo = (type: string) => {
  const info = FILE_TYPE_INFO[type] ?? { label: type.toUpperCase(), color: "text-[var(--c-muted)]", paged: false };
  return type === "web" || type === "images" ? { ...info, label: t(info.label) } : info;
};

export function fmtTime(sec: number | null | undefined): string {
  if (sec == null || !isFinite(sec)) return "–:––";
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Shell({
  children,
  back,
  wide = false,
}: {
  children: ReactNode;
  back?: string;
  wide?: boolean; // room for the page next to the player on a computer
}) {
  const width = wide ? "max-w-[760px] lg:max-w-[1180px]" : "max-w-[760px]";
  const { data: session } = authClient.useSession();
  const { t, lang } = useT();
  return (
    <div className="min-h-screen bg-[var(--c-bg)] text-[var(--c-text)]">
      {/* Sticky, so the way back to the library is always one tap away (also on long pages). */}
      {/* Plain links (full page loads): they always work, also right after a new
          version goes live while an older page is still open on the phone. */}
      <header className="sticky top-0 z-20 border-b border-[var(--c-line)] bg-[color-mix(in_srgb,var(--c-bg)_95%,transparent)] backdrop-blur">
        <div className={`mx-auto flex ${width} items-center gap-2 px-5 py-3 sm:gap-3`}>
          {back ? (
            <a
              href={back}
              className="rounded-lg px-2 py-2 text-[15px] whitespace-nowrap text-[var(--c-muted)] hover:text-[var(--c-text)]"
            >
              ← {back === "/library" ? t("Library") : t("Back")}
            </a>
          ) : null}
          <a
            href="/"
            aria-label={t("HeyVera home")}
            className="flex items-center gap-2 rounded-lg py-1 text-[22px] font-extrabold tracking-tight"
            style={{ ["--vera-mark-bg" as string]: "#85CED1", ["--vera-mark-fg" as string]: "#0B0F14" }}
          >
            <LogoMark size={26} />
            {/* On a phone the way back needs the room. */}
            <span className={back ? "hidden sm:inline" : ""}>HeyVera</span>
          </a>
          <div className="flex-1" />
          <LangSelect
            lang={lang}
            label={t("Language")}
            className="h-9 w-9 shrink-0 rounded-full text-[13px] font-semibold text-[var(--c-muted)] focus-within:bg-[var(--c-surface2)] hover:bg-[var(--c-surface2)] hover:text-[var(--c-text)]"
          />
          <ThemeToggle className="grid h-9 w-9 place-items-center rounded-full text-[var(--c-muted)] hover:bg-[var(--c-surface2)] hover:text-[var(--c-text)]" />
          {session?.user ? (
            <a
              href="/account"
              aria-label={t("My account")}
              className="grid h-9 min-w-9 shrink-0 place-items-center rounded-full text-[13px] whitespace-nowrap text-[var(--c-muted)] hover:text-[var(--c-text)] sm:px-1"
            >
              <span className="hidden sm:inline">{t("My account")}</span>
              <svg className="sm:hidden" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.300 1.900 7.500 5.500" />
              </svg>
            </a>
          ) : null}
        </div>
      </header>
      <main className={`mx-auto ${width} px-5 pb-16`}>{children}</main>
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
    <div className={`rounded-2xl bg-[var(--c-surface)] p-5 ${className}`}>
      {children}
    </div>
  );
}
// ---------- plan & usage (v1.3) ----------

export interface Usage {
  plan: "trial" | "free" | "plus" | "pro" | "unlimited";
  limitSeconds: number | null;
  usedSeconds: number;
  remainingSeconds: number | null;
  periodEndsAt: string | null;
  podcast: boolean;
  textDownload: boolean;
  ocrPages: number;
  billing: {
    enabled: boolean;
    plan: "plus" | "pro" | null;
    interval: "month" | "year" | null;
    status: string | null;
    cancelAtPeriodEnd: boolean;
    renewsAt: string | null;
    store?: "stripe" | "app_store" | null;
    setup?: { key: string; webhook: boolean };
  };
}

export function useUsage() {
  return useQuery({
    queryKey: ["usage"],
    queryFn: () => api<Usage>("/api/usage"),
    staleTime: 30_000,
  });
}

// "2 h 40 min", "18 min", "0 min"
export function fmtAllowance(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return t("{m} min", { m });
  return m === 0 ? t("{h} h", { h }) : t("{h} h {m} min", { h, m });
}

const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "long" });

// One line about the plan, e.g. "Trial: 2 h 40 min of new audio left, until 13 December."
export function usageLine(u: Usage): string | null {
  if (u.plan === "unlimited" || u.remainingSeconds === null) return null;
  const left = fmtAllowance(u.remainingSeconds);
  const until = fmtDay(u.periodEndsAt!);
  if (u.plan === "trial")
    return t("Trial week: {left} of new audio left, until {until}.", { left, until });
  if (u.plan === "plus" || u.plan === "pro")
    return t("{plan}: {left} of new audio left this month (renews {until}).", {
      plan: u.plan === "plus" ? "Plus" : "Pro",
      left,
      until,
    });
  return t("Free plan: {left} of new audio left this month (renews {until}).", { left, until });
}

export function UsageNote({ className = "" }: { className?: string }) {
  useT();
  const { data } = useUsage();
  if (!data) return null;
  const line = usageLine(data);
  if (!line) return null;
  const empty = (data.remainingSeconds ?? 1) <= 0;
  const pct =
    data.limitSeconds && data.limitSeconds > 0
      ? Math.min(100, (data.usedSeconds / data.limitSeconds) * 100)
      : 0;
  return (
    <div className={`rounded-xl bg-[var(--c-surface)] px-4 py-3 text-[13px] ${className}`}>
      <div className={empty ? "text-[var(--c-warn)]" : "text-[var(--c-muted)]"}>
        {line}
        {empty ? ` ${t("Listening again to what you already made stays free.")}` : ""}
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--c-surface2)]">
        <div className="h-full rounded-full bg-[#85CED1]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
