import sql from "./sql";
import { detectLanguage, isLanguage, type Language } from "./lang";

// The document's language: saved at upload (documents.detected_language). Documents
// uploaded before v0.7 have none; it is detected from their text once and saved.
export async function documentLanguage(documentId: string): Promise<Language> {
  const rows = (await sql`
    SELECT detected_language FROM documents WHERE id = ${documentId}
  `) as unknown as { detected_language: string | null }[];
  const saved = rows[0]?.detected_language;
  if (isLanguage(saved)) return saved;
  const sections = (await sql`
    SELECT content FROM document_sections WHERE "documentId" = ${documentId} ORDER BY idx LIMIT 20
  `) as unknown as { content: string }[];
  const detected = detectLanguage(sections.map((s) => s.content).join("\n")) ?? "en";
  await sql`UPDATE documents SET detected_language = ${detected} WHERE id = ${documentId}`;
  return detected;
}
