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

const UPLOAD_TYPES = ["pdf", "pptx", "docx", "txt", "md", "rtf"] as const;
const PHOTO_TYPES = ["jpg", "jpeg", "png", "webp", "heic", "heif"];
const MAX_PHOTOS = 30;


function StatusBadge({ status }: { status: Doc["status"] }) {
  const map = {
    processing: ["Processing", "text-[var(--c-warn)]"],
    ready: ["Ready", "text-[var(--c-ok)]"],
    error: ["Error", "text-[var(--c-danger)]"],
  } as const;
  const [label, color] = map[status];
  return <span className={`shrink-0 text-[12px] font-semibold ${color}`}>{label}</span>;
}

export default function Library() {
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
        ? `Delete "${label}" and all of its listens?`
        : `Delete the listen "${label}"?`;
    if (!window.confirm(msg)) return;
    setError(null);
    try {
      await api(`/api/${kind}/${itemId}`, { method: "DELETE" });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["documents"] }),
        queryClient.invalidateQueries({ queryKey: ["narrations"] }),
      ]);
    } catch (e) {
      setError(friendlyError(e, "Could not delete"));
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
      return setError("Choose one document at a time, or several photos of pages.");
    return onFile(files[0]);
  }

  // Photos of printed pages → one document, one page per photo (read with OCR).
  async function onPhotos(photos: File[]) {
    if (photos.length > MAX_PHOTOS)
      return setError(`Choose up to ${MAX_PHOTOS} photos at a time.`);
    const big = photos.find((p) => p.size > MAX_DOCUMENT_BYTES);
    if (big) return setError(`"${big.name}" is too large. The maximum is ${MAX_DOCUMENT_MB} MB.`);
    let step: "upload" | "extract" = "upload";
    try {
      const fileUrls: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        setBusy(photos.length > 1 ? `Uploading photo ${i + 1} of ${photos.length}…` : "Uploading…");
        fileUrls.push(await uploadFile(photos[i]));
      }
      step = "extract";
      setBusy(photos.length > 1 ? `Reading ${photos.length} pages…` : "Reading the page…");
      const doc = await api<{ id: string; status: string; error: string | null }>(
        "/api/documents",
        { method: "POST", body: JSON.stringify({ fileType: "images", fileUrls }) }
      );
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      if (doc.status === "ready") window.location.href = `/belge/${doc.id}`;
      else setError(doc.error || "No text could be read from the photos.");
    } catch (e) {
      setError(
        friendlyError(
          e,
          step === "upload" ? "The photo could not be uploaded" : "The photos could not be read"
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
          ? "Old .doc/.ppt files are not supported. Save the file as .docx or .pptx and try again."
          : "Supported files: PDF, Word (.docx), PowerPoint (.pptx), TXT, Markdown, RTF and photos (JPG, PNG, HEIC)."
      );
    if (file.size > MAX_DOCUMENT_BYTES)
      return setError(
        `The file is too large (${(file.size / 1024 / 1024).toFixed(1)} MB). The maximum is ${MAX_DOCUMENT_MB} MB.`
      );

    let step: "upload" | "extract" = "upload";
    try {
      setBusy("Uploading…");
      const fileUrl = await uploadFile(file);
      step = "extract";
      setBusy("Extracting text…");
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
      else setError(doc.error || "The document could not be processed.");
    } catch (e) {
      setError(
        friendlyError(
          e,
          step === "upload"
            ? "The file could not be uploaded"
            : "The file was uploaded but its text could not be extracted"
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
      setBusy("Reading the page…");
      const doc = await api<{ id: string; status: string; error: string | null }>(
        "/api/documents",
        { method: "POST", body: JSON.stringify({ url }) }
      );
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      setLink("");
      if (doc.status === "ready") window.location.href = `/belge/${doc.id}`;
      else setError(doc.error || "The page could not be processed.");
    } catch (e) {
      setError(friendlyError(e, "The link could not be added"));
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
                Your account and all of its data have been deleted.
              </div>
            )}
          <h1 className="text-[34px] font-extrabold">HeyVera</h1>
          <p className="max-w-[380px] text-[15px] text-[var(--c-muted)]">
            Listen to your PDFs and PowerPoint decks on the go: read word for
            word, explained, or summed up in 5 minutes.
          </p>
          <div className="mt-2 flex gap-3">
            <a
              href="/account/signin?callbackUrl=/library"
              className="rounded-2xl bg-[#85CED1] px-8 py-3 text-[16px] font-bold text-[#0B0F14]"
            >
              Sign in
            </a>
            <a
              href="/account/signup?callbackUrl=/library"
              className="rounded-2xl bg-[var(--c-surface2)] px-8 py-3 text-[16px] font-bold"
            >
              Sign up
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
      <h1 className="text-[28px] font-extrabold">Library</h1>
      <p className="mt-1 text-[14px] text-[var(--c-muted)]">
        Listen to your documents and web articles.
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
          {busy || "+ Add document"}
        </button>
        <button
          onClick={() => cameraRef.current?.click()}
          disabled={!!busy}
          aria-label="Take a photo of a page"
          title="Take a photo of a page"
          className="flex w-[60px] shrink-0 items-center justify-center rounded-2xl bg-[var(--c-surface2)] text-[var(--c-text)] disabled:opacity-60"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
            <circle cx="12" cy="12.5" r="3.5" />
          </svg>
        </button>
      </div>
      <p className="mt-2 text-center text-[12px] text-[var(--c-muted)]">
        PDF, Word, PowerPoint, TXT, Markdown, RTF or photos of pages · up to {MAX_DOCUMENT_MB} MB
      </p>
      <p className="mt-1 text-center text-[13px] font-semibold text-[var(--c-accent-soft-text)]">
        Want to see the pages while you listen? Add a PDF or photos.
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
          placeholder="…or paste a link: article, PDF, Google Doc"
          className="min-w-0 flex-1 rounded-2xl border-2 border-[var(--c-line)] bg-[var(--c-surface)] px-4 py-3 text-[15px] text-[var(--c-text)] outline-none focus:border-[#85CED1]"
        />
        <button
          type="submit"
          disabled={!!busy || !link.trim()}
          className="shrink-0 rounded-2xl bg-[var(--c-surface2)] px-5 text-[15px] font-bold text-[var(--c-text)] disabled:opacity-50"
        >
          Add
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
            Recent listens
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
                      {modeLabel(n.mode, n.style)} · {Number(n.ready_count)}/
                      {Number(n.total_count)} parts ready
                    </div>
                  </div>
                  <button
                    title="Delete listen"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void remove("narrations", n.id, n.document_title);
                    }}
                    className="shrink-0 rounded-lg px-2 py-1 text-[13px] text-[var(--c-muted)] hover:bg-[var(--c-danger-soft)] hover:text-[var(--c-danger)]"
                  >
                    Delete
                  </button>
                  <span className="shrink-0 text-[var(--c-accent-text)]">▶</span>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-[16px] font-bold text-[var(--c-muted)]">Documents</h2>
        {docsQuery.isLoading ? (
          <p className="text-[var(--c-muted)]">Loading…</p>
        ) : docsQuery.isError ? (
          <p className="text-[var(--c-danger)]">{(docsQuery.error as Error).message}</p>
        ) : docs.length === 0 ? (
          <p className="py-10 text-center text-[var(--c-muted)]">
            No documents yet. Add your first one with the button above.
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
                          ? `${d.page_count} ${Number(d.page_count) === 1 ? "page" : "pages"}`
                          : `${d.page_count} ${Number(d.page_count) === 1 ? "section" : "sections"}`}
                      </div>
                    </div>
                    <StatusBadge status={d.status} />
                    <button
                      title="Delete document"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void remove("documents", d.id, d.title);
                      }}
                      className="shrink-0 rounded-lg px-2 py-1 text-[13px] text-[var(--c-muted)] hover:bg-[var(--c-danger-soft)] hover:text-[var(--c-danger)]"
                    >
                      Delete
                    </button>
                  </div>
                  {d.status === "error" && d.error_message && (
                    <div className="mt-2 text-[12px] text-[var(--c-danger)] [overflow-wrap:anywhere]">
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
      <p className="mt-10 text-center text-[13px] text-[var(--c-muted)]">
        <a href="/" className="underline-offset-4 hover:text-[var(--c-text)] hover:underline">
          About HeyVera
        </a>
        <span className="mx-2">·</span>
        <a href="/privacy" className="underline-offset-4 hover:text-[var(--c-text)] hover:underline">
          Privacy
        </a>
      </p>
    </Shell>
  );
}