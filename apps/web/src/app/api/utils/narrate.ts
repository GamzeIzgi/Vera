// Segment generation: LLM script -> TTS -> upload -> save. Called on demand
// from POST /api/narrations/[id]/generate for one segment at a time.

import { listenerMessage, warnOwnerIfNeeded } from "./ai-errors";
import sql from "./sql";
import { generateText, generateTextWithImages, describeImage } from "./llm";
import { undescribedImages, renderImages, imageMarker, withoutChartLabels } from "./images";
import { heardPages, pageStarts, startsFromShares } from "./part-pages";
import {
  parsePageSpec,
  filterSectionsByPages,
  stripPageMarkers,
  pagesIn,
} from "./pages";
import { synthesizeSpeech, synthesizeDialogue } from "./tts";
import { upload } from "./upload";
import { randomUUID } from "crypto";

type Mode = "read" | "explain" | "abstract";
import {
  LANG_NAME_TR as LANG_NAME,
  NOTHING_TO_READ,
  SLIDE_WORD,
  NOTES_LABEL,
  isLanguage,
  type Language,
} from "./lang";
import { documentLanguage } from "./doc-language";
import { planStatus, limitMessage, recordUsage } from "./plan";
import { claimPart } from "./turns";

// Length targets for Explain mode, as a share of the original section length.
const LENGTH_SHARE: Record<string, string> = {
  short: "Yaklaşık orijinal uzunluğun %40 kadar yaz.",
  normal: "Yaklaşık orijinal uzunluğun %70 kadar yaz.",
  full: "Orijinal uzunluğa yakın bir uzunlukta yaz.",
};

// Where an Explain part sits in the whole narration (v0.6.2): so it continues from the
// previous part instead of starting over, and names things as the page shows them.
export interface ExplainContext {
  partNo?: number; // 1-based part number inside its section
  partCount?: number;
  previousTail?: string; // end of what the listener heard just before (or its source)
  previousIsScript?: boolean;
  hasPageImage?: boolean;
}

function explainContextRules(ctx: ExplainContext): string {
  const rules: string[] = [];
  if (ctx.hasPageImage) {
    rules.push(
      `- Ekte bu parçanın ait olduğu sayfanın görüntüsü var. Görüntüyü başlıkları, kutu/öğe adlarını ve sayfa düzenini anlamak için kullan. Yalnızca "BÖLÜM METNİ"ndeki içeriği anlat; görüntüde olup bu metinde olmayan kısımlar önceki ya da sonraki parçalarda anlatılıyor, onlara girme.`
    );
  }
  rules.push(
    `- Belgedeki başlıkları ve adları (rol, ürün, kişi, kutu ve madde başlıkları) mutlaka kendi adlarıyla söyle; "birinci grup", "ilk kutu", "son grup" gibi sıra numaralı ifadeler kullanma. Bir paragrafın başlığı metinde yoksa sayfa görüntüsünden ya da bağlamdan bul.
- Öğeleri sıralarken "son olarak", "en sonda", "sonuncu" gibi ifadeleri yalnızca sayfadaki listenin gerçekten son öğesi için kullan; bu metnin son öğesi listenin sonu olmayabilir. Emin değilsen sıra bildiren geçiş kullanma, öğeye adıyla geç.`
  );
  if (ctx.previousTail) {
    rules.push(
      `- Dinleyici az önce önceki kısmı dinledi (aşağıda "ÖNCEKİ KISMIN SONU"). Selamlama ya da giriş yapma; belgeyi, sayfayı veya sayfanın genel konusunu yeniden tanıtma; önceki kısımda anlatılanları tekrarlama. Kısa ve doğal bir geçişle kaldığın yerden devam et.`
    );
  }
  if (ctx.partNo && ctx.partCount && ctx.partNo < ctx.partCount) {
    rules.push(
      `- Bu, bu bölümün ${ctx.partNo}/${ctx.partCount}. parçası; anlatım sonraki parçada devam edecek. Sonunda toparlama, özet ya da kapanış cümlesi kurma.`
    );
  }
  return rules.join("\n") + "\n";
}

// Abstract length: about 12% of the document, between 80 and 700 words
// (700 words ≈ 5 minutes of speech).
export function abstractTargetWords(documentText: string): number {
  const words = documentText.split(/\s+/).filter(Boolean).length;
  const target = Math.round((words * 0.12) / 10) * 10;
  return Math.min(700, Math.max(80, target));
}

function buildPrompt(
  mode: Mode,
  language: Language,
  style: string | null,
  length: string | null,
  sectionTitle: string,
  content: string,
  docTitle: string,
  ctx: ExplainContext = {}
): string {
  const lang = LANG_NAME[language];
  // Visual descriptions arrive in the text as "[Görsel: …]" / "[Image: …]".
  const hasVisuals = /\[(Görsel|Image): /.test(content);
  if (mode === "read") {
    return `Aşağıdaki metni, sesli okumaya uygun hale getir. Orijinal metni aynen koru; yalnızca şunları yap:
- Sayfa numaralarını, başlık/altbilgileri ve dipnot işaretlerini kaldır.
- Sesli okunamayacak şeyleri (tablo, grafik etiketleri) kısa konuşma cümlelerine çevir.
- Madde işaretlerini ve markdown işaretlerini kaldır; URL'leri kaldır.
- Metni ${lang} olarak, olduğu gibi, değiştirmeden okunur biçimde döndür. Sadece düz metin döndür, başka açıklama yazma.

BELGE: ${docTitle}
BÖLÜM: ${sectionTitle}

METİN:
${content}`;
  }
  if (mode === "explain") {
    const podcast = style === "podcast";
    const lengthRule = LENGTH_SHARE[length || "normal"] || LENGTH_SHARE.normal;
    return `Aşağıdaki belge bölümünü, sesli dinleme için ${lang} olarak açıkla. Belge başka bir dilde olabilir; anlatımın tamamı ${lang} olmalı. Kurallar:
- Kısa, net konuşma cümleleri kullan. Jargon kelimeleri tanımla.
- Grafik ve tabloları kelimelerle tarif et.
- Belgede olmayan bilgi UYDURMA. Bağlam eklersen "Belgede yok ama..." de.
- Madde işareti, markdown, URL kullanma. Sadece sesli okunacak düz metin döndür.
- ${lengthRule}
${
  hasVisuals
    ? `- Metindeki "[Görsel: …]" notları belgedeki görselleri (grafik, şema, fotoğraf) anlatır. Bunları ilgili yerde doğal biçimde anlat, örneğin "Burada bir şema var; …". Köşeli parantezleri ve "Görsel:" etiketini okuma.\n`
    : ""
}${
      podcast
        ? `- Çıktı, iki sunucu arasında doğal bir sohbet olmalı. Her satır "HOST_A:" veya "HOST_B:" ile başlar. Sunucular birbirine kısa sorular sorup cevap verir.`
        : `- Tek anlatıcı sesi kullan.`
    }
${explainContextRules(ctx)}
BELGE: ${docTitle}
BÖLÜM: ${sectionTitle}
${
  ctx.previousTail
    ? `\nÖNCEKİ KISMIN SONU (${
        ctx.previousIsScript ? "dinleyicinin az önce duyduğu anlatım" : "önceki kısmın kaynak metni"
      }; sadece bağlam için, tekrar anlatma):\n…${ctx.previousTail}\n`
    : ""
}
BÖLÜM METNİ:
${content}`;
  }
  // abstract — length follows the document: short documents get a short briefing.
  const targetWords = abstractTargetWords(content);
  return `Aşağıdaki belge için sesli dinlenecek kısa bir brifing yaz. Belge başka bir dilde olabilir; brifingin tamamı ${lang} olmalı.

Uzunluk: en fazla ${targetWords} kelime. Belge kısa ya da basitse daha da kısa yaz; doldurmak için uzatma, tekrar etme.

İçerik (yalnızca belgede olanlar, bu sırayla):
- Belgenin ana mesajı, tek cümlede.
- En önemli noktalar.
- Önemli sayılar ve ne anlama geldikleri.
- Kararlar ve aksiyon maddeleri — sadece belgede varsa; yoksa hiç bahsetme.${
    hasVisuals
      ? `\n- Metindeki "[Görsel: …]" notları belgedeki grafik ve şemaları anlatır; önemli rakam ve bulguları özete kat.`
      : ""
  }

Kurallar: kısa konuşma cümleleri, madde işareti yok, başlık yok, markdown yok, URL yok. Belgede olmayan bilgi ekleme. Sadece düz metin döndür.

BELGE BAŞLIĞI: ${docTitle}

BELGE İÇERİĞİ:
${content}`;
}

// Read mode in another language: translate faithfully, nothing added or left out.
function translatePrompt(text: string, language: Language, docTitle: string): string {
  const lang = LANG_NAME[language];
  return `Aşağıdaki metni ${lang} diline çevir. Kurallar:
- Anlamı birebir koru; özetleme, açıklama ekleme, bir şey atlama.
- Sesli okunacak; doğal ve akıcı ${lang} kullan. Sayıları ve birimleri ${lang} okunuşuna uygun yaz.
- Özel adları (kişi, şirket, ürün adları) çevirme.
- Sadece çeviriyi düz metin olarak döndür; başlık, açıklama, markdown ekleme.

BELGE: ${docTitle}

METİN:
${text}`;
}

// After each segment: all ready -> ready, all error -> error, else generating.
async function updateNarrationStatus(narrationId: string): Promise<void> {
  const counts = await sql`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status = 'ready')::int AS ready,
      COUNT(*) FILTER (WHERE status = 'error')::int AS errors
    FROM narration_segments WHERE "narrationId" = ${narrationId}
  `;
  const { total, ready, errors } = counts[0];
  const status =
    ready === total ? "ready" : errors === total ? "error" : "generating";
  await sql`UPDATE narrations SET status = ${status} WHERE id = ${narrationId}`;
}

// ---------- splitting & cleanup ----------

// Max characters of source text per segment. Keeps each generate request short
// (~2–3 minutes of audio, one LLM call + 1–2 TTS calls) so it finishes well within
// the server's time limit.
export const PART_MAX_CHARS = 2400;
export const EXPLAIN_PART_MAX_CHARS = 1600;
// Explain keeps a page whole up to this size (see splitByPages), so one page's
// explanation isn't cut in the middle.
export const EXPLAIN_PAGE_HARD_MAX = 2600;

// Split a section into parts of at most maxChars, on paragraph, then sentence boundaries.
export function splitIntoParts(
  text: string,
  maxChars = PART_MAX_CHARS
): string[] {
  const clean = text.replace(/\r/g, "").trim();
  if (clean.length <= maxChars) return clean ? [clean] : [];
  const units: string[] = [];
  for (const para of clean.split(/\n{2,}/)) {
    const p = para.trim();
    if (!p) continue;
    if (p.length <= maxChars) {
      units.push(p);
      continue;
    }
    const sentences = p.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) || [p];
    let cur = "";
    for (const sent of sentences) {
      if (cur && cur.length + sent.length > maxChars) {
        units.push(cur.trim());
        cur = "";
      }
      if (sent.length > maxChars) {
        // no sentence breaks at all: hard cut on spaces
        let rest = sent;
        while (rest.length > maxChars) {
          let cut = rest.lastIndexOf(" ", maxChars);
          if (cut <= 0) cut = maxChars;
          units.push(rest.slice(0, cut).trim());
          rest = rest.slice(cut);
        }
        cur = rest;
      } else {
        cur += sent;
      }
    }
    if (cur.trim()) units.push(cur.trim());
  }
  const parts: string[] = [];
  let cur = "";
  for (const u of units) {
    if (cur && cur.length + 2 + u.length > maxChars) {
      parts.push(cur);
      cur = "";
    }
    cur = cur ? `${cur}\n\n${u}` : u;
  }
  if (cur) parts.push(cur);
  return parts;
}

// Read mode: light cleanup for speech, no LLM needed.
// - drops page-number lines and URLs, strips bullet symbols
// - turns PPTX markers into spoken text ("--- Slayt 3 ---" → "Slayt 3.")
// - joins lines that the PDF wrapped in the middle of a sentence, so the voice
//   doesn't pause mid-sentence
export function cleanForSpeech(text: string, language: Language = "tr"): string {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => !/^(sayfa|page)?\s*\d+(\s*(\/|of)\s*\d+)?$/i.test(l)) // page numbers
    .map((l) =>
      l
        .replace(/^---\s*(?:Slayt|Slide)\s+(\d+)\s*---$/i, `${SLIDE_WORD[language]} $1.`)
        .replace(
          /^\[(?:Konuşmacı notları|Speaker notes):\s*(.*)\]$/i,
          `${NOTES_LABEL[language]}: $1`
        )
        .replace(/https?:\/\/\S+/g, "")
        .replace(/^[•▪●◦■□➢►\-–*]\s*/, "")
        .trim()
    );

  const out: string[] = [];
  for (const line of lines) {
    if (!line) {
      if (out.length && out[out.length - 1] !== "") out.push(""); // keep paragraph breaks
      continue;
    }
    const prev = out[out.length - 1];
    // Previous line ends mid-sentence and this one continues it (starts lowercase/digit/opening punctuation)
    if (
      prev &&
      !/[.!?:;…]["')\]]?$/.test(prev) &&
      /^[a-zçğıöşü0-9(,"']/.test(line)
    ) {
      out[out.length - 1] = `${prev} ${line}`;
    } else {
      out.push(line);
    }
  }
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

// Visuals described per request (in parallel). Keeps each request short.
const DESCRIBE_BATCH = 6;

// Columns added after the first release (created by apps/web/migrations/*.sql,
// run once in the Neon SQL Editor — never at app startup):
//  narrations.describe_images (v0.5) — NULL = mode default: Explain on, Read off;
//                                      Abstract always uses visuals.
//  narrations.pages (v0.6)          — page selection like "1-3, 5"; NULL = all pages.

export function visualsOn(
  mode: Mode,
  describeImages: boolean | null | undefined
): boolean {
  if (mode === "abstract") return true;
  if (describeImages === null || describeImages === undefined)
    return mode === "explain";
  return describeImages;
}

// A segment's "script" column holds either the SOURCE text (set when the narration is
// created) or, after the LLM step, the finished SCRIPT, marked with this prefix.
const SCRIPT_MARK = "[[VERA_SCRIPT]]\n";

// Generate one segment, ONE STEP per call, so every request stays well under the
// ~100 s gateway timeout (HTTP 524):
//   step 1 (Explain/Abstract): LLM writes the script → saved, segment back to 'pending'
//          → returns 'scripted'; the client then calls again.
//          Abstract: the summary is split into ~2.5-minute segments here.
//   step 2: TTS + upload → 'ready'. (Read mode goes straight to step 2.)
// force=true also re-claims a segment stuck in 'generating'.
// URLs of the page screenshots (PDF) for the given pages, in page order.
// Page images are "[[IMG:…]]" markers inside the page's text (see attachVisuals).
async function pageImageUrls(documentId: string, pages: number[]): Promise<string[]> {
  if (pages.length === 0) return [];
  const rows = (await sql`
    SELECT content FROM document_sections WHERE "documentId" = ${documentId} ORDER BY idx
  `) as unknown as { content: string }[];
  const wanted = new Set(pages);
  const found = new Map<number, string>();
  let page = 0;
  for (const row of rows) {
    for (const line of row.content.split("\n")) {
      const pm = line.trim().match(/^\[\[P:(\d+)\]\]$/);
      if (pm) {
        page = Number(pm[1]);
        continue;
      }
      if (!wanted.has(page) || found.has(page)) continue;
      const im = line.match(/\[\[IMG:(https?:[^\]|#]+)/);
      if (im) found.set(page, im[1]);
    }
  }
  return pages.filter((p) => found.has(p)).map((p) => found.get(p)!);
}

// Context for an Explain part: its place in the section and the end of the part before.
async function explainContext(
  narrationId: string,
  idx: number,
  title: string
): Promise<ExplainContext> {
  const ctx: ExplainContext = {};
  const m = title.match(/\((\d+)\/(\d+)\)\s*$/);
  if (m) {
    ctx.partNo = Number(m[1]);
    ctx.partCount = Number(m[2]);
  }
  if (idx === 0) return ctx;
  const prev = (await sql`
    SELECT script, status FROM narration_segments
    WHERE "narrationId" = ${narrationId} AND idx = ${idx - 1}
  `) as unknown as { script: string | null; status: string }[];
  const p = prev[0];
  if (!p?.script) return ctx;
  let text: string;
  if (p.script.startsWith(SCRIPT_MARK)) {
    text = p.script.slice(SCRIPT_MARK.length);
    ctx.previousIsScript = true;
  } else if (p.status === "ready") {
    text = p.script;
    ctx.previousIsScript = true;
  } else {
    text = renderImages(stripPageMarkers(p.script), "strip");
    ctx.previousIsScript = false;
  }
  text = text.replace(/^HOST_[AB]:\s*/gm, "").replace(/\s+/g, " ").trim();
  if (text) ctx.previousTail = text.length > 700 ? text.slice(-700) : text;
  return ctx;
}

export async function generateSegment(
  narrationId: string,
  idx: number,
  force = false
): Promise<{
  result: "ready" | "scripted" | "error" | "busy" | "limit";
  error?: string;
}> {
  // At most a few parts of a listen are in work at once; the others wait here.
  const claimed = await claimPart(narrationId, idx, force);
  if (!claimed) return { result: "busy" };

  const segmentId = claimed.id;
  const stored = claimed.script;

  try {
    const narrations = await sql`
      SELECT n.mode, n.style, n.length, n.language, n."documentId", n."userId",
             n.describe_images, n.pages, d.title AS doc_title, d.file_type, d.page_count
      FROM narrations n
      JOIN documents d ON d.id = n."documentId"
      WHERE n.id = ${narrationId}
    `;
    if (narrations.length === 0) throw new Error("Narration not found");
    const narration = narrations[0];
    const mode = narration.mode as Mode;
    const language: Language = isLanguage(narration.language)
      ? narration.language
      : "tr";
    const style = narration.style as string | null;
    const length = narration.length as string | null;
    const docTitle = narration.doc_title as string;
    const imagesOn = visualsOn(
      mode,
      narration.describe_images as boolean | null
    );

    // Plan limits (v1.3): no new audio once the trial/monthly allowance is used up.
    // The part goes back to "pending", so it can be made later (next month / paid plan).
    const userId = String(narration.userId);
    const plan = await planStatus(userId);
    if (plan.remainingSeconds !== null && plan.remainingSeconds <= 0) {
      await sql`UPDATE narration_segments SET status = 'pending' WHERE id = ${segmentId}`;
      await updateNarrationStatus(narrationId);
      return { result: "limit", error: limitMessage(plan) };
    }

    let script: string;
    // Read: [page, where it begins in the script], for the page view.
    let starts: [number, number][] | null = null;

    if (stored && stored.startsWith(SCRIPT_MARK)) {
      // Script already written in an earlier call → go to audio.
      script = stored.slice(SCRIPT_MARK.length);
    } else {
      // Source text for this segment
      let sectionTitle: string = claimed.title || "Section";
      let content: string;
      if (mode === "abstract") {
        const allSections = (await sql`
          SELECT title, content FROM document_sections
          WHERE "documentId" = ${narration.documentId} ORDER BY idx
        `) as unknown as { title: string; content: string }[];
        sectionTitle = "Summary";
        // Only the selected pages (narrations.pages), if any.
        const selected = narration.pages
          ? parsePageSpec(String(narration.pages), Number(narration.page_count) || 9999)
          : null;
        content = filterSectionsByPages(allSections, selected)
          .map((sec) => `## ${sec.title}\n${sec.content}`)
          .join("\n\n")
          .slice(0, 60000);
      } else if (stored) {
        content = stored;
      } else {
        // Narrations created before v0.3: one segment per whole section.
        const rows = (await sql`
          SELECT title, content FROM document_sections
          WHERE "documentId" = ${narration.documentId} AND idx = ${idx}
        `) as unknown as { title: string; content: string }[];
        if (rows.length === 0) throw new Error("Section not found");
        sectionTitle = rows[0].title;
        content = rows[0].content;
      }

      // Pages this part comes from (Explain looks at their page images).
      const partPages = pagesIn(content);
      const withPages = content;
      // Page markers ("[[P:3]]") are only for page selection; never spoken or sent to the LLM.
      content = stripPageMarkers(content);

      // STEP 0 (only if visuals are on): describe up to DESCRIBE_BATCH visuals, save the
      // descriptions in the document (shared by all its narrations) and in this segment,
      // then return; the client calls again until every visual is described.
      const pendingImages = imagesOn ? undescribedImages(content) : [];
      if (pendingImages.length > 0) {
        const kind = narration.file_type === "pdf" ? "page" : "picture";
        const batch = pendingImages.slice(0, DESCRIBE_BATCH);
        const describeStart = Date.now();
        const descriptions = await Promise.all(
          batch.map(async (url) => {
            try {
              return await describeImage(url, language, kind);
            } catch (e) {
              const msg = e instanceof Error ? e.message : String(e);
              // Quota / key problems must be visible; anything else just skips the visual.
              if (/\b(429|401|403)\b|API key|_API_KEY/.test(msg)) throw e;
              console.warn("Visual skipped", url, msg);
              return "SKIP";
            }
          })
        );
        console.log(
          `[timing] part ${idx} visuals ${batch.length} in ${Date.now() - describeStart} ms`
        );
        let updatedSource = stored;
        for (let k = 0; k < batch.length; k++) {
          const before = imageMarker(batch[k]);
          const after = imageMarker(batch[k], descriptions[k]);
          await sql`
            UPDATE document_sections SET content = REPLACE(content, ${before}, ${after})
            WHERE "documentId" = ${narration.documentId}
          `;
          if (updatedSource)
            updatedSource = updatedSource.split(before).join(after);
        }
        await sql`
          UPDATE narration_segments SET script = ${updatedSource}, status = 'pending'
          WHERE id = ${segmentId}
        `;
        await updateNarrationStatus(narrationId);
        return { result: "scripted" };
      }

      const readTranslated =
        mode === "read" &&
        language !== (await documentLanguage(String(narration.documentId)));

      if (mode === "read" && !readTranslated) {
        // Read mode needs no LLM: the text is read as it is → straight to audio.
        // Visuals: spoken as "Image: …" lines, or left out.
        const speak = (text: string) =>
          cleanForSpeech(
            renderImages(stripPageMarkers(text), imagesOn ? "speak" : "strip", language),
            language
          );
        const source = imagesOn ? withoutChartLabels(withPages) : withPages;
        script = speak(source);
        starts = pageStarts(source, speak);
      } else if (readTranslated) {
        // Read in another language: a faithful translation (STEP 1), audio next call.
        const source = cleanForSpeech(
          renderImages(imagesOn ? stripPageMarkers(withoutChartLabels(withPages)) : content, imagesOn ? "speak" : "strip", language),
          language
        );
        const translated = source.trim()
          ? await generateText(translatePrompt(source, language, docTitle), {
              maxTokens: 8192,
            })
          : "";
        await sql`
          UPDATE narration_segments
          SET script = ${SCRIPT_MARK + translated}, status = 'pending'
          WHERE id = ${segmentId}
        `;
        await updateNarrationStatus(narrationId);
        return { result: "scripted" };
      } else {
        content = renderImages(content, imagesOn ? "llm" : "strip", language);
        // Explain: continue from the previous part, and look at the page itself
        // (PDF page screenshot) to get headings and names that the text lacks.
        let ctx: ExplainContext = {};
        let images: string[] = [];
        if (mode === "explain") {
          ctx = await explainContext(narrationId, idx, sectionTitle);
          // PDF page images and photos of pages: Explain looks at the page itself.
          if (
            (imagesOn && narration.file_type === "pdf") ||
            narration.file_type === "images"
          ) {
            images = (
              await pageImageUrls(String(narration.documentId), partPages)
            ).slice(0, 2);
            ctx.hasPageImage = images.length > 0;
          }
        }
        const prompt = buildPrompt(
          mode,
          language,
          style,
          length,
          sectionTitle,
          content,
          docTitle,
          ctx
        );
        const llmOpts = { maxTokens: mode === "abstract" ? 4096 : 8192 };
        // STEP 1: LLM script, saved; audio is made in the next call.
        const writeStart = Date.now();
        const written = images.length
          ? await generateTextWithImages(prompt, images, llmOpts)
          : await generateText(prompt, llmOpts);
        if (!written.trim()) throw new Error("The AI returned an empty text");
        console.log(`[timing] part ${idx} script (${mode}) ${Date.now() - writeStart} ms`);

        if (mode === "abstract") {
          // Split the summary into short segments (one TTS call each).
          const parts = splitIntoParts(written);
          const n = parts.length;
          const title = (k: number) =>
            n > 1 ? `Summary (${k + 1}/${n})` : "Summary";
          await sql`
            UPDATE narration_segments
            SET script = ${SCRIPT_MARK + parts[0]}, title = ${title(
            0
          )}, status = 'pending'
            WHERE id = ${segmentId}
          `;
          for (let k = 1; k < n; k++) {
            await sql`
              INSERT INTO narration_segments (id, "narrationId", "userId", idx, title, script, status)
              VALUES (${randomUUID()}, ${narrationId}, ${narration.userId}, ${
              idx + k
            },
                      ${title(k)}, ${SCRIPT_MARK + parts[k]}, 'pending')
            `;
          }
        } else {
          await sql`
            UPDATE narration_segments
            SET script = ${SCRIPT_MARK + written}, status = 'pending'
            WHERE id = ${segmentId}
          `;
        }
        await updateNarrationStatus(narrationId);
        return { result: "scripted" };
      }
    }

    if (!script.trim()) {
      // Nothing to say (e.g. only a decorative picture): a short note instead of an error.
      script = NOTHING_TO_READ[language];
    }

    // STEP 2: TTS (MP3) + upload
    const audio =
      mode === "explain" && style === "podcast"
        ? await synthesizeDialogue(script, language)
        : await synthesizeSpeech(script, language);

    const uploadStart = Date.now();
    const up = await upload({ buffer: audio.mp3, contentType: "audio/mpeg" });
    console.log(`[timing] part ${idx} upload ${Date.now() - uploadStart} ms`);
    if ("error" in up) throw new Error(`Audio upload failed: ${up.error}`);

    // A part without page markers in its source (voiced again) keeps what was saved.
    let pages: string | null = null;
    if (mode !== "abstract") {
      if (!starts?.length) {
        const [saved] = (await sql`
          SELECT pages FROM narration_segments WHERE id = ${segmentId}
        `) as unknown as { pages: string | null }[];
        starts = startsFromShares(saved?.pages, script.length);
      }
      pages = heardPages(starts, audio.heard, audio.duration);
    }

    await sql`
      UPDATE narration_segments
      SET pages = COALESCE(${pages}::text, pages), script = ${script}, audio_url = ${up.url}, duration = ${audio.duration}, status = 'ready'
      WHERE id = ${segmentId}
    `;
    await recordUsage(userId, narrationId, audio.duration);

    await updateNarrationStatus(narrationId);
    return { result: "ready" };
  } catch (e) {
    console.error(`Segment ${idx} generation error`, e);
    await warnOwnerIfNeeded(e);
    await sql`UPDATE narration_segments SET status = 'error' WHERE id = ${segmentId}`.catch(
      () => {}
    );
    await updateNarrationStatus(narrationId).catch(() => {});
    return {
      result: "error",
      error: listenerMessage(e),
    };
  }
}