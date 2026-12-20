import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import { planStatus } from "@/app/api/utils/plan";
import { isLanguage, NOTHING_TO_READ } from "@/app/api/utils/lang";
import { docxFileName, downloadStamp, textDocx, type TextPart } from "@/app/api/utils/text-docx";

const KIND: Record<string, string> = { read: "Text", explain: "Explained", abstract: "Summary" };

// GET /api/narrations/[id]/text — the text of a listen as a Word file. Trial, Plus and
// Pro; only when every part is ready, so nobody gets half a text.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  try {
    const rows = await sql`
      SELECT n.mode, n.style, n.language, n.pages, d.title AS document_title
      FROM narrations n LEFT JOIN documents d ON d.id = n."documentId"
      WHERE n.id = ${id} AND n."userId" = ${userId}
    `;
    if (rows.length === 0)
      return Response.json({ error: "Narration not found" }, { status: 404 });
    const n = rows[0];

    const plan = await planStatus(userId);
    if (!plan.textDownload) {
      return Response.json(
        { error: "Downloading the text is part of the Plus and Pro plans.", limit: true },
        { status: 403 }
      );
    }

    const segments = (await sql`
      SELECT title, script, status FROM narration_segments
      WHERE "narrationId" = ${id} ORDER BY idx
    `) as unknown as { title: string; script: string | null; status: string }[];
    const ready = segments.filter((s) => s.status === "ready").length;
    if (segments.length === 0 || ready < segments.length) {
      return Response.json(
        { error: `The text can be downloaded when all parts are ready (${ready}/${segments.length}).` },
        { status: 409 }
      );
    }

    const language = isLanguage(n.language) ? n.language : "en";
    const mode = String(n.mode);
    const parts: TextPart[] = segments
      .map((s) => ({
        // A summary is one text, cut only for the audio: no headings inside it.
        title: mode === "abstract" ? null : s.title,
        text: (s.script || "").trim(),
      }))
      .filter((p) => p.text && p.text !== NOTHING_TO_READ[language]);

    const title = String(n.document_title || "Document");
    const kind = KIND[mode] ?? "Text";
    const languageName = new Intl.DisplayNames(["en"], { type: "language" }).of(language);
    // Vercel adds the visitor's time zone to every request.
    const stamp = downloadStamp(new Date(), request.headers.get("x-vercel-ip-timezone"));
    const subtitle = [
      n.style === "podcast" ? `${kind} (podcast)` : kind,
      languageName,
      n.pages ? `Pages ${n.pages}` : null,
      `Downloaded ${stamp.text}`,
      "Made with HeyVera",
    ]
      .filter(Boolean)
      .join(" · ");

    const file = await textDocx({ title, subtitle, language, parts });
    const name = docxFileName(title, kind, stamp.file);
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="HeyVera.docx"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("GET /api/narrations/[id]/text error", e);
    return Response.json({ error: "The text could not be prepared. Please try again." }, { status: 500 });
  }
}
