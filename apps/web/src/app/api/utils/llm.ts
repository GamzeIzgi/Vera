import { LANG_NAME_TR, type Language } from "./lang";

// LLM provider — swap providers here. Default: Google Gemini.
// Uses LLM_API_KEY from project secrets.

// Tried in order. If a model is unavailable (400/403/404), the next one is used.
// (gemini-2.5-flash is closed to new users since late 2026.)
// Model ids checked against Google's model list (Nov 2026). Each model has its own capacity,
// so when one is overloaded the next one usually answers.
const GEMINI_LLM_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
];

// Newer Gemini models spend part of the output budget on "thinking";
// keep enough room so long Read/Explain scripts are not cut off.
const MIN_OUTPUT_TOKENS = 16384;

// "Overloaded" / rate-limit / server errors are usually temporary.
export const TEMPORARY_STATUSES = [429, 500, 502, 503, 504];
export const RETRY_DELAYS_MS = [3000]; // 1 retry per model, then the next model (keeps requests short)

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Our tasks (reading, explaining, summarising a document) need little reasoning.
// Low thinking makes answers much faster, which keeps requests under the gateway
// timeout. If a model rejects the setting (HTTP 400), we resend without it.
const THINKING_CONFIG = { thinkingLevel: "low" };

type Part =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

// One Gemini generateContent call with retries and model fallback (see top of file).
async function callGemini(
  parts: Part[],
  opts?: { system?: string; maxTokens?: number }
): Promise<string> {
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) throw new Error("LLM_API_KEY is not set");

  let lastError: Error | null = null;
  for (const model of GEMINI_LLM_MODELS) {
    let res: Response | null = null;
    let useThinkingConfig = true;
    // Temporary errors (overloaded/rate limit): wait and retry the same model, then move on.
    for (let attempt = 0; attempt < RETRY_DELAYS_MS.length + 1; attempt++) {
      if (attempt > 0) await sleep(RETRY_DELAYS_MS[attempt - 1]);
      res = await exportFetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            ...(opts?.system
              ? { systemInstruction: { parts: [{ text: opts.system }] } }
              : {}),
            contents: [{ role: "user", parts }],
            generationConfig: {
              maxOutputTokens: Math.max(
                opts?.maxTokens ?? 0,
                MIN_OUTPUT_TOKENS
              ),
              temperature: 0.7,
              ...(useThinkingConfig ? { thinkingConfig: THINKING_CONFIG } : {}),
            },
          }),
        }
      );
      if (res.status === 400 && useThinkingConfig) {
        // Model may not support thinkingLevel → same model again without it (no wait).
        useThinkingConfig = false;
        attempt--;
        continue;
      }
      if (!TEMPORARY_STATUSES.includes(res.status)) break;
    }
    if (!res) continue;

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      lastError = new Error(
        `Gemini LLM error ${res.status} (${model}): ${body.slice(0, 300)}`
      );
      const isLast = model === GEMINI_LLM_MODELS[GEMINI_LLM_MODELS.length - 1];
      // Unavailable model or still overloaded after retries → try the next model.
      if (
        !isLast &&
        [400, 403, 404, ...TEMPORARY_STATUSES].includes(res.status)
      )
        continue;
      throw lastError;
    }

    const data = await res.json();
    const candidate = data?.candidates?.[0];
    const text =
      candidate?.content?.parts
        ?.filter((p: { thought?: boolean }) => !p.thought)
        .map((p: { text?: string }) => p.text || "")
        .join("") || "";
    if (!text.trim()) {
      throw new Error(
        `Gemini LLM returned empty response (${model}, finishReason: ${
          candidate?.finishReason ?? "unknown"
        })`
      );
    }
    return text.trim();
  }
  throw lastError || new Error("All LLM models failed");
}

export async function generateText(
  prompt: string,
  opts?: { system?: string; maxTokens?: number }
): Promise<string> {
  return callGemini([{ text: prompt }], opts);
}

// Text generation that also looks at images (e.g. the page an Explain part comes from).
// Images that can't be fetched are left out; the text prompt still goes.
export async function generateTextWithImages(
  prompt: string,
  imageUrls: string[],
  opts?: { system?: string; maxTokens?: number }
): Promise<string> {
  const images: Part[] = [];
  for (const url of imageUrls) {
    try {
      const res = await exportFetch(url);
      if (!res.ok) continue;
      const bytes = Buffer.from(await res.arrayBuffer());
      const mimeType = (res.headers.get("content-type") || "image/png").split(";")[0];
      images.push({ inlineData: { mimeType, data: bytes.toString("base64") } });
    } catch (e) {
      console.warn("Page image skipped", url, e);
    }
  }
  return callGemini([...images, { text: prompt }], opts);
}

// Scanned PDFs (v0.8): read the text of one page image (OCR). Returns "" for a page
// without text.
export async function ocrPageImage(image: { data: Buffer; mimeType: string }): Promise<string> {
  const text = await callGemini(
    [
      { inlineData: { mimeType: image.mimeType, data: image.data.toString("base64") } },
      {
        text: `This is a scanned page of a document. Transcribe ALL of its text exactly as written, in the original language, in natural reading order (follow columns). Put headings on their own line and keep paragraph breaks as blank lines. Do not translate, summarize, comment or describe pictures. Skip page numbers and running headers/footers. If the page has no text, answer only EMPTY.`,
      },
    ],
    { maxTokens: 8192 }
  );
  return /^\s*EMPTY\s*$/i.test(text) ? "" : text.trim();
}

// Describe one visual for a listener who cannot see it. Returns "SKIP" when the image
// has nothing worth saying (logo, decoration, a page with only plain text).
export async function describeImage(
  imageUrl: string,
  language: Language,
  kind: "page" | "picture"
): Promise<string> {
  const res = await exportFetch(imageUrl.split("#")[0]);
  if (!res.ok) throw new Error(`Image fetch failed (${res.status})`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const mimeType = (res.headers.get("content-type") || "image/png").split(
    ";"
  )[0];

  const what =
    kind === "page"
      ? "Bu, bir iş belgesinin bir sayfasının görüntüsü. Sayfadaki düz metin paragrafları zaten sesli okunuyor; onları TEKRARLAMA. Yalnızca grafik, şema, tablo, diyagram ve fotoğrafları anlat. Sadece görselin içinde yazan ve metinde olmayabilecek önemli başlıkları da ekleyebilirsin."
      : "Bu, bir iş sunumundaki bir görsel.";
  const prompt = `${what}
Arabada sesli dinleyen ve görseli göremeyen birine, görselin ne anlattığını 1–3 kısa cümleyle ${
    LANG_NAME_TR[language] ?? "İngilizce"
  } açıkla.
- Grafikse: neyi ölçtüğünü, ana eğilimi ve en önemli 1–3 rakamı söyle.
- Şema veya akışsa: ana parçaları ve nasıl bağlandıklarını söyle.
- Fotoğrafsa: kısaca ne gösterdiğini söyle.
Logo, süs, arka plan, simge gibi anlamsız görseller ya da sayfada anlatılacak bir görsel yoksa yalnızca SKIP yaz.
Sadece açıklamayı yaz; "Bu görselde" gibi giriş, madde işareti veya markdown kullanma.`;

  const text = await callGemini(
    [
      { inlineData: { mimeType, data: bytes.toString("base64") } },
      { text: prompt },
    ],
    { maxTokens: 1024 }
  );
  return /^\s*SKIP\b/i.test(text) ? "SKIP" : text.replace(/\s+/g, " ").trim();
}
import { exportFetch as exportFetch } from "../../../lib/export-server-fetch";
