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
import { after } from "next/server";
import { randomUUID } from "crypto";
import { isLanguage } from "@/app/api/utils/lang";
import { documentLanguage } from "@/app/api/utils/doc-language";
import { planStatus, limitMessage } from "@/app/api/utils/plan";
import { partTitles, repeatedLines } from "@/app/api/utils/titles";
import { forListening } from "@/app/api/utils/references";
import { improveTitles, needsAiTitles } from "@/app/api/utils/ai-titles";

// One listen can have at most this many parts (~2 min each, so about 5 hours).
// Longer requests get a clear message to choose pages instead of a timeout.
const MAX_PARTS = 150;
// Abstract reads at most this much text (the summary prompt's limit).
const ABSTRACT_MAX_CHARS = 60000;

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
      SELECT id, status, page_count, file_type FROM documents WHERE id = ${documentId} AND "userId" = ${userId}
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
      // The summary reads at most ABSTRACT_MAX_CHARS. Longer selections used to be cut
      // silently (only the first pages were summarized); now the listener is told.
      {
        const allSections = (await sql`
          SELECT title, content FROM document_sections
          WHERE "documentId" = ${documentId} ORDER BY idx
        `) as unknown as { title: string; content: string }[];
        const chars = filterSectionsByPages(allSections, pageList).reduce(
          (n, sec) => n + (sec.content || "").length + (sec.title || "").length + 4,
          0
        );
        if (chars > ABSTRACT_MAX_CHARS) {
          const total = Number(docs[0].page_count) || 0;
          const perPage = chars / Math.max(1, pageList ? pageList.length : total || 1);
          const fit = Math.max(5, Math.floor(ABSTRACT_MAX_CHARS / Math.max(1, perPage) / 5) * 5);
          await sql`DELETE FROM narrations WHERE id = ${narrationId}`;
          return Response.json(
            {
              error: `This is too long for one summary. Choose up to about ${fit} pages (for example 1-${fit}) under Pages, or use Explain for the whole document.`,
            },
            { status: 400 }
          );
        }
      }
      segments.push({ title: "Summary", source: null });
    } else {
      const allSections = (await sql`
        SELECT title, content FROM document_sections
        WHERE "documentId" = ${documentId} ORDER BY idx
      `) as unknown as { title: string; content: string }[];
      const selected = filterSectionsByPages(allSections, pageList);
      // PDFs: footnotes, reference lists and page headers are not read out.
      const sections = docs[0].file_type === "pdf" ? forListening(selected) : selected;
      const imagesOn = visualsOn(mode, describe);
      const drafts: { text: string; sectionTitle: string }[] = [];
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
        for (const part of split.parts) {
          // A part with nothing to say (e.g. only a picture while visuals are off) is skipped.
          const text = stripPageMarkers(part);
          const keep = imagesOn ? text.trim() !== "" : renderImages(text, "strip").trim() !== "";
          // A PDF's section titles are guesses too (chart rows in older uploads): not used.
          const sectionTitle = docs[0].file_type === "pdf" ? "" : sec.title;
          if (keep) drafts.push({ text: part, sectionTitle });
        }
      }
      if (drafts.length > MAX_PARTS) {
        await sql`DELETE FROM narrations WHERE id = ${narrationId}`;
        const hours = Math.round((drafts.length * 2) / 60);
        return Response.json(
          {
            error: `That is about ${hours} hours of listening (${drafts.length} parts), more than one listen can hold. Choose pages under Pages, for example 1-40.`,
          },
          { status: 400 }
        );
      }
      // Titles from headings found in the text (chart labels, broken sentences and
      // running headers are ignored), otherwise the pages ("Page 24").
      const repeated = repeatedLines(allSections.map((s) => s.content || ""));
      const titles = partTitles(drafts, repeated);
      drafts.forEach((d, i) => segments.push({ title: titles[i], source: d.text }));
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
    // All parts in one statement (one INSERT per part took minutes for long
    // documents and ended in a gateway timeout).
    await sql`
      INSERT INTO narration_segments (id, "narrationId", "userId", idx, title, script, status)
      SELECT t.id, ${narrationId}, ${userId}, t.idx, t.title, t.script, 'pending'
      FROM unnest(${segments.map(() => randomUUID())}::text[], ${segments.map((_, i) => i)}::int[],
                  ${segments.map((s) => s.title)}::text[], ${segments.map((s) => s.source)}::text[])
           AS t(id, idx, title, script)
    `;

    // Better titles from each part's content, after the response (the listen doesn't wait).
    if (mode !== "abstract" && needsAiTitles(docs[0].file_type)) {
      const titled = segments.map((s) => ({ title: s.title, text: s.source ?? "" }));
      after(() => improveTitles(narrationId, titled, narrationLanguage));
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