import sql from "./sql";
import { deleteStoredFiles } from "@/lib/uploads/delete-files";

// Files stored for documents (the upload, page images and pictures) and for their
// narrations (audio). Used to delete them from storage when the rows are deleted.

const IMG_URL_RE = /\[\[IMG:(https?:[^\]|#]+)/g;

export async function documentFileUrls(documentIds: string[]): Promise<string[]> {
  if (documentIds.length === 0) return [];
  const urls: string[] = [];
  const docs = (await sql`
    SELECT file_url FROM documents WHERE id = ANY(${documentIds})
  `) as unknown as { file_url: string | null }[];
  for (const d of docs) if (d.file_url) urls.push(d.file_url);
  const sections = (await sql`
    SELECT content FROM document_sections WHERE "documentId" = ANY(${documentIds})
  `) as unknown as { content: string }[];
  for (const s of sections) for (const m of s.content.matchAll(IMG_URL_RE)) urls.push(m[1]);
  const audio = (await sql`
    SELECT s.audio_url FROM narration_segments s
    JOIN narrations n ON n.id = s."narrationId"
    WHERE n."documentId" = ANY(${documentIds}) AND s.audio_url IS NOT NULL
  `) as unknown as { audio_url: string }[];
  for (const a of audio) urls.push(a.audio_url);
  return urls;
}

export async function narrationFileUrls(narrationId: string): Promise<string[]> {
  const rows = (await sql`
    SELECT audio_url FROM narration_segments
    WHERE "narrationId" = ${narrationId} AND audio_url IS NOT NULL
  `) as unknown as { audio_url: string }[];
  return rows.map((r) => r.audio_url);
}

// Best effort; never throws.
export async function removeFiles(urls: string[]): Promise<void> {
  try {
    await deleteStoredFiles(urls);
  } catch (e) {
    console.warn("File cleanup failed", e);
  }
}

// Deletes documents with their sections, narrations, segments and listening progress,
// then their stored files. The caller checks ownership.
export async function deleteDocuments(documentIds: string[]): Promise<void> {
  if (documentIds.length === 0) return;
  const urls = await documentFileUrls(documentIds);
  await sql`
    DELETE FROM playback_progress
    WHERE "narrationId" IN (SELECT id FROM narrations WHERE "documentId" = ANY(${documentIds}))
  `;
  await sql`
    DELETE FROM narration_segments
    WHERE "narrationId" IN (SELECT id FROM narrations WHERE "documentId" = ANY(${documentIds}))
  `;
  await sql`DELETE FROM narrations WHERE "documentId" = ANY(${documentIds})`;
  await sql`DELETE FROM document_sections WHERE "documentId" = ANY(${documentIds})`;
  await sql`DELETE FROM documents WHERE id = ANY(${documentIds})`;
  await removeFiles(urls);
}
