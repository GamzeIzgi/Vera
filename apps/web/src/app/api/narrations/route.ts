import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/authUser";
import {
  splitIntoParts,
  PART_MAX_CHARS,
  EXPLAIN_PART_MAX_CHARS,
  EXPLAIN_PAGE_HARD_MAX,
  visualsOn,
} from "@/app/api/utils/narrate";
import {
  parsePageSpec,
  formatPages,
  filterSectionsByPages,
  stripPageMarkers,
  splitByPages,
} from "@/app/api/utils/pages";
import { renderImages } from "@/app/api/utils/images";
import { randomUUID } from "crypto";
import { isLanguage } from "@/app/api/utils/lang";
import { documentLanguage } from "@/app/api/utils/doc-language";
import { planStatus, limitMessage } from "@/app/api/utils/plan";

export const maxDuration = 60;

// POST /api/narrations — create a narration AND all its pending segments
// (one per section; Abstract = one segment). Generation happens on demand
// from POST /api/narrations/[id]/generate.
// Body: { documentId, mode, style, length, language, describeImages?, pages? ("1-3, 5") }
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const { documentId, mode, style, length, language, describeImages, pages } = body;
    // true/false from the mode screen; missing (older clients) = mode default
    const describe =
      typeof describeImages === "boolean" ? describeImages : null;
    if (!documentId || !["read", "explain", "abstract"].includes(mode)) {
      return Response.json(
        { error: "documentId and mode are required" },
        { status: 400 }
      );
    }
    // language: a language code, or "auto"/missing = the document's own language.
    // Read in another language than the document's = read it translated.
    const wantsAuto = language == null || language === "" || language === "auto";
    if (!wantsAuto && !isLanguage(language)) {
      return Response.json({ error: "Invalid language" }, { status: 400 });
    }

    // Verify document belongs to user and is ready
    const docs = await sql`
      SELECT id, status, page_count FROM documents WHERE id = ${documentId} AND "userId" = ${userId}
    `;
    if (docs.length === 0)
      return Response.json({ error: "Document not found" }, { status: 404 });
    if (docs[0].status !== "ready") {
      return Response.json(
        { error: "The document is not ready yet" },
        { status: 400 }
      );
    }

    // Page selection: "1-3, 5" (optional). Empty/missing = whole document.
    let pageList: number[] | null = null;
    if (typeof pages === "string" && pages.trim()) {
      try {
        pageList = parsePageSpec(pages, Number(docs[0].page_count) || 1);
      } catch (e) {
        return Response.json(
          { error: e instanceof Error ? e.message : "Invalid page selection" },
          { status: 400 }
        );
      }
    }
    const pagesText = pageList ? formatPages(pageList) : null;

    // Plan limits (v1.3)
    const plan = await planStatus(userId);
    if (plan.remainingSeconds !== null && plan.remainingSeconds <= 0) {
      return Response.json({ error: limitMessage(plan), limit: true }, { status: 402 });
    }
    if (mode === "explain" && style === "podcast" && !plan.podcast) {
      return Response.json(
        {
          error:
            "The two-host podcast style is part of the trial and the Plus and Pro plans. Choose Single narrator to listen now.",
          limit: true,
        },
        { status: 403 }
      );
    }

    const narrationLanguage = wantsAuto ? await documentLanguage(documentId) : language;

    const narrationId = randomUUID();
    await sql`
      INSERT INTO narrations (id, "userId", "documentId", mode, style, length, language, status,
                              describe_images, pages)
      VALUES (${narrationId}, ${userId}, ${documentId}, ${mode}, ${style || null}, ${length || null},
              ${narrationLanguage}, 'generating', ${describe}, ${pagesText})
    `;

    // Create pending segments. Read/Explain: each section is split into short parts
    // (~2–3 min of audio each) so every generate request stays fast. The part's source
    // text is kept in "script" until the audio is made. Abstract: one segment.
    const segments: { title: string; source: string | null }[] = [];
    if (mode === "abstract") {
      segments.push({ title: "Summary", source: null });
    } else {
      const allSections = (await sql`
        SELECT title, content FROM document_sections
        WHERE "documentId" = ${documentId} ORDER BY idx
      `) as unknown as { title: string; content: string }[];
      const sections = filterSectionsByPages(allSections, pageList);
      const imagesOn = visualsOn(mode, describe);
      let carryPage = 0;
      for (const sec of sections) {
        // Explain: smaller parts so the written script fits one TTS call
        // (podcast/"full" scripts can be longer than the source). Parts follow page
        // boundaries; in Explain a page up to EXPLAIN_PAGE_HARD_MAX stays whole, so the
        // explanation of one page isn't cut in the middle.
        const max = mode === "explain" ? EXPLAIN_PART_MAX_CHARS : PART_MAX_CHARS;
        const split = splitByPages(
          sec.content || "",
          max,
          mode === "explain" ? EXPLAIN_PAGE_HARD_MAX : max,
          splitIntoParts,
          carryPage
        );
        carryPage = split.lastPage;
        const parts = split.parts.filter((part) => {
          // A part with nothing to say (e.g. only a picture while visuals are off) is skipped.
          const text = stripPageMarkers(part);
          return imagesOn ? text.trim() !== "" : renderImages(text, "strip").trim() !== "";
        });
        parts.forEach((part, k) => {
          segments.push({
            title:
              parts.length > 1
                ? `${sec.title} (${k + 1}/${parts.length})`
                : sec.title,
            source: part,
          });
        });
      }
    }
    if (segments.length === 0) {
      await sql`UPDATE narrations SET status = 'error' WHERE id = ${narrationId}`;
      return Response.json(
        {
          error: pageList
            ? "No readable text on the selected pages"
            : "No readable text in the document",
        },
        { status: 400 }
      );
    }
    for (let i = 0; i < segments.length; i++) {
      await sql`
        INSERT INTO narration_segments (id, "narrationId", "userId", idx, title, script, status)
        VALUES (${randomUUID()}, ${narrationId}, ${userId}, ${i}, ${
        segments[i].title
      },
                ${segments[i].source}, 'pending')
      `;
    }

    return Response.json({ id: narrationId });
  } catch (e) {
    console.error("POST /api/narrations error", e);
    return Response.json({ error: "Could not start the narration. Please try again." }, { status: 500 });
  }
}

// GET /api/narrations — list user's narrations
export async function GET() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await sql`
    SELECT n.id, n."documentId" AS document_id, n.mode, n.style, n.length, n.language, n.status,
      n.created_at, d.title AS document_title,
      (SELECT COALESCE(SUM(s.duration), 0) FROM narration_segments s
        WHERE s."narrationId" = n.id AND s.status = 'ready') AS ready_duration,
      (SELECT COUNT(*) FROM narration_segments s WHERE s."narrationId" = n.id AND s.status = 'ready') AS ready_count,
      (SELECT COUNT(*) FROM narration_segments s WHERE s."narrationId" = n.id) AS total_count
    FROM narrations n
    JOIN documents d ON d.id = n."documentId"
    WHERE n."userId" = ${userId}
    ORDER BY n.created_at DESC
  `;
  return Response.json({ narrations: rows });
}