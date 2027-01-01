"use client";

// Vera — Library: documents, upload, recent listens.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";
import {
  api,
  uploadFile,
  friendlyError,
  fileTypeInfo,
  UsageNote,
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
import { useT } from "@/i18n/client";

const UPLOAD_TYPES = ["pdf", "pptx", "docx", "txt", "md", "rtf"] as const;
const PHOTO_TYPES = ["jpg", "jpeg", "png", "webp", "heic", "heif"];
const MAX_PHOTOS = 30;


function StatusBadge({ status }: { status: Doc["status"] }) {
  const { t } = useT();
  const map = {
    processing: ["Processing", "text-[var(--c-warn)]"],
    ready: ["Ready", "text-[var(--c-ok)]"],
    error: ["Error", "text-[var(--c-danger)]"],
  } as const;
  const [label, color] = map[status];
  return <span className={`shrink-0 text-[12px] font-semibold ${color}`}>{t(label)}</span>;
}

export default function Library() {
  const { t, tn, tServer } = useT();
  const { data: session, isPending } = authClient.useSession();
  const signedIn = !!session?.user;
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");
  // Shown after the account was deleted (/?deleted=1).
  const [deletedNotice, setDeletedNotice] = useState(false);
  useEffect(() => {
    setDeletedNotice(new URLSearchParams(window.location.search).get("deleted") === "1");
  }, []);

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
        ? t('Delete "{label}" and all of its listens?', { label })
        : t('Delete the listen "{label}"?', { label });
    if (!window.confirm(msg)) return;
    setError(null);
    try {
      await api(`/api/${kind}/${itemId}`, { method: "DELETE" });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["documents"] }),
        queryClient.invalidateQueries({ queryKey: ["narrations"] }),
      ]);
    } catch (e) {
      setError(friendlyError(e, t("Could not delete")));
    }
  }

  // Files from the picker: one document, or one or more photos of pages.
  async function onFiles(list: FileList | null | undefined) {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    setError(null);
    const isPhoto = (f: File) =>
      f.type.startsWith("image/") ||
      PHOTO_TYPES.some((t) => f.name.toLowerCase().endsWith(`.${t}`));
    if (files.every(isPhoto)) return onPhotos(files);
    if (files.length > 1)
      return setError(t("Choose one document at a time, or several photos of pages."));
    return onFile(files[0]);
  }

  // Photos of printed pages → one document, one page per photo (read with OCR).
  async function onPhotos(photos: File[]) {
    if (photos.length > MAX_PHOTOS)
      return setError(t("Choose up to {n} photos at a time.", { n: MAX_PHOTOS }));
    const big = photos.find((p) => p.size > MAX_DOCUMENT_BYTES);
    if (big) return setError(`${big.name}: ${t("The file is too large. The maximum is {mb} MB.", { mb: MAX_DOCUMENT_MB })}`);
    let step: "upload" | "extract" = "upload";
    try {
      const fileUrls: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        setBusy(
          photos.length > 1 ? t("Uploading photo {a} of {b}…", { a: i + 1, b: photos.length }) : t("Uploading…")
        );
        fileUrls.push(await uploadFile(photos[i]));
      }
      step = "extract";
      setBusy(photos.length > 1 ? t("Reading the pages…") : t("Reading the page…"));
      const doc = await api<{ id: string; status: string; error: string | null }>(
        "/api/documents",
        { method: "POST", body: JSON.stringify({ fileType: "images", fileUrls }) }
      );
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      if (doc.status === "ready") window.location.href = `/belge/${doc.id}`;
      else setError(doc.error ? tServer(doc.error) : t("No text could be read from the photos."));
    } catch (e) {
      setError(
        friendlyError(
          e,
          step === "upload" ? t("The file could not be uploaded.") : t("No text could be read from the photos.")
        )
      );
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    const name = file.name.toLowerCase();
    const fileType = UPLOAD_TYPES.find((t) => name.endsWith(`.${t}`)) ?? null;
    if (!fileType)
      return setError(
        name.endsWith(".doc") || name.endsWith(".ppt")
          ? t("Old .doc/.ppt files are not supported. Save the file as .docx or .pptx and try again.")
          : t("Supported files: PDF, Word (.docx), PowerPoint (.pptx), TXT, Markdown, RTF and photos.")
      );
    if (file.size > MAX_DOCUMENT_BYTES)
      return setError(
        t("The file is too large. The maximum is {mb} MB.", { mb: MAX_DOCUMENT_MB })
      );

    let step: "upload" | "extract" = "upload";
    try {
      setBusy(t("Uploading…"));
      const fileUrl = await uploadFile(file);
      step = "extract";
      setBusy(t("Reading the document…"));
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
      else setError(doc.error ? tServer(doc.error) : t("The document could not be processed."));
    } catch (e) {
      setError(
        friendlyError(
          e,
          step === "upload"
            ? t("The file could not be uploaded.")
            : t("The document could not be processed.")
        )
      );
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  // Add a document from a link (web page, PDF/Word link, Google Docs/Slides share link).
  async function onLink() {
    const url = link.trim();
    if (!url) return;
    setError(null);
    try {
      setBusy(t("Reading the page…"));
      const doc = await api<{ id: string; status: string; error: string | null }>(
        "/api/documents",
        { method: "POST", body: JSON.stringify({ url }) }
      );
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      setLink("");
      if (doc.status === "ready") window.location.href = `/belge/${doc.id}`;
      else setError(doc.error ? tServer(doc.error) : t("The page could not be processed."));
    } catch (e) {
      setError(friendlyError(e, t("The page could not be processed.")));
    } finally {
      setBusy(null);
    }
  }

  if (isPending) return <Shell>{null}</Shell>;

  if (!signedIn) {
    return (
      <Shell>
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          {deletedNotice && (
              <div className="rounded-xl bg-[var(--c-surface2)] px-4 py-3 text-[14px] text-[var(--c-ok)]">
                {t("Your account and all of its data have been deleted.")}
              </div>
            )}
          <h1 className="text-[34px] font-extrabold">HeyVera</h1>
          <p className="max-w-[380px] text-[15px] text-[var(--c-muted)]">
            {t("Listen to your PDFs and PowerPoint decks on the go: read word for word, explained, or summed up in 5 minutes.")}
          </p>
          <div className="mt-2 flex gap-3">
            <a
              href="/account/signin?callbackUrl=/library"
              className="rounded-2xl bg-[#85CED1] px-8 py-3 text-[16px] font-bold text-[#0B0F14]"
            >
              {t("Sign in")}
            </a>
            <a
              href="/account/signup?callbackUrl=/library"
              className="rounded-2xl bg-[var(--c-surface2)] px-8 py-3 text-[16px] font-bold"
            >
              {t("Sign up")}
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
      <h1 className="text-[28px] font-extrabold">{t("Library")}</h1>
      <p className="mt-1 text-[14px] text-[var(--c-muted)]">
        {t("Listen to your documents and web articles.")}
      </p>
      <UsageNote className="mt-4" />

      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.pptx,.docx,.txt,.md,.rtf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,application/rtf,image/*"
        className="hidden"
        onChange={(e) => void onFiles(e.target.files)}
      />
      {/* Opens the camera directly on phones */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void onFiles(e.target.files)}
      />
      <div className="mt-5 flex gap-2">
        <button
          onClick={() => inputRef.current?.click()}
          disabled={!!busy}
          className="min-w-0 flex-1 rounded-2xl bg-[#85CED1] py-4 text-[17px] font-bold text-[#0B0F14] disabled:opacity-60"
        >
          {busy || `+ ${t("Add document")}`}
        </button>
        <button
          onClick={() => cameraRef.current?.click()}
          disabled={!!busy}
          aria-label={t("Take a photo of a page")}
          title={t("Take a photo of a page")}
          className="flex w-[60px] shrink-0 items-center justify-center rounded-2xl bg-[var(--c-surface2)] text-[var(--c-text)] disabled:opacity-60"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
            <circle cx="12" cy="12.5" r="3.5" />
          </svg>
        </button>
      </div>
      <p className="mt-2 text-center text-[12px] text-[var(--c-muted)]">
        {t("PDF, Word, PowerPoint, TXT, Markdown, RTF or photos of pages · up to {mb} MB", { mb: MAX_DOCUMENT_MB })}
      </p>
      <p className="mt-1 text-center text-[13px] font-semibold text-[var(--c-accent-soft-text)]">
        {t("Want to see the pages while you listen? Add a PDF or photos.")}
      </p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void onLink();
        }}
      >
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          type="url"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          placeholder={t("Paste a link: article, PDF, Google Doc")}
          className="min-w-0 flex-1 rounded-2xl border-2 border-[var(--c-line)] bg-[var(--c-surface)] px-4 py-3 text-[15px] text-[var(--c-text)] outline-none focus:border-[#85CED1]"
        />
        <button
          type="submit"
          disabled={!!busy || !link.trim()}
          className="shrink-0 rounded-2xl bg-[var(--c-surface2)] px-5 text-[15px] font-bold text-[var(--c-text)] disabled:opacity-50"
        >
          {t("Add")}
        </button>
      </form>

      {error && (
        <div className="mt-3 rounded-xl bg-[var(--c-danger-soft)] p-3 text-[14px] text-[var(--c-danger)]">
          {error}
        </div>
      )}

      {narrations.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-[16px] font-bold text-[var(--c-muted)]">
            {t("Recent listens")}
          </h2>
          <div className="flex flex-col gap-2">
            {narrations.slice(0, 5).map((n) => (
              <Link key={n.id} href={`/dinle/${n.id}`}>
                <Card className="flex items-center gap-3 py-4 hover:bg-[var(--c-surface2)]">
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 font-semibold [overflow-wrap:anywhere]">
                      {n.document_title}
                    </div>
                    <div className="text-[13px] text-[var(--c-muted)]">
                      {modeLabel(n.mode, n.style)} ·{" "}
                      {t("{a}/{b} parts ready", { a: Number(n.ready_count), b: Number(n.total_count) })}
                    </div>
                  </div>
                  <button
                    title={t("Delete listen")}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void remove("narrations", n.id, n.document_title);
                    }}
                    className="shrink-0 rounded-lg px-2 py-1 text-[13px] text-[var(--c-muted)] hover:bg-[var(--c-danger-soft)] hover:text-[var(--c-danger)]"
                  >
                    {t("Delete")}
                  </button>
                  <span className="shrink-0 text-[var(--c-accent-text)]">▶</span>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-[16px] font-bold text-[var(--c-muted)]">{t("Documents")}</h2>
        {docsQuery.isLoading ? (
          <p className="text-[var(--c-muted)]">{t("Loading…")}</p>
        ) : docsQuery.isError ? (
          <p className="text-[var(--c-danger)]">{friendlyError(docsQuery.error, t("Something went wrong."))}</p>
        ) : docs.length === 0 ? (
          <p className="py-10 text-center text-[var(--c-muted)]">
            {t("No documents yet. Add your first one with the buttons above.")}
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {docs.map((d) => {
              const body = (
                <Card
                  className={
                    d.status === "ready" ? "hover:bg-[var(--c-surface2)]" : "opacity-70"
                  }
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--c-surface2)] text-[12px] font-bold ${
                        fileTypeInfo(d.file_type).color
                      }`}
                    >
                      {fileTypeInfo(d.file_type).label}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 font-bold [overflow-wrap:anywhere]">
                        {d.title}
                      </div>
                      <div className="text-[13px] text-[var(--c-muted)]">
                        {fileTypeInfo(d.file_type).paged
                          ? tn("{n} page", "{n} pages", Number(d.page_count))
                          : tn("{n} section", "{n} sections", Number(d.page_count))}
                      </div>
                    </div>
                    <StatusBadge status={d.status} />
                    <button
                      title={t("Delete document")}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void remove("documents", d.id, d.title);
                      }}
                      className="shrink-0 rounded-lg px-2 py-1 text-[13px] text-[var(--c-muted)] hover:bg-[var(--c-danger-soft)] hover:text-[var(--c-danger)]"
                    >
                      {t("Delete")}
                    </button>
                  </div>
                  {d.status === "error" && d.error_message && (
                    <div className="mt-2 text-[12px] text-[var(--c-danger)] [overflow-wrap:anywhere]">
                      {tServer(d.error_message)}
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
      <p className="mt-10 text-center text-[13px] text-[var(--c-muted)]">
        <a href="/" className="underline-offset-4 hover:text-[var(--c-text)] hover:underline">
          {t("About HeyVera")}
        </a>
        <span className="mx-2">·</span>
        <a href="/privacy" className="underline-offset-4 hover:text-[var(--c-text)] hover:underline">
          {t("Privacy")}
        </a>
      </p>
    </Shell>
  );
}