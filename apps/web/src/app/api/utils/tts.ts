import {
  TEMPORARY_STATUSES,
  RETRY_DELAYS_MS,
  sleep,
} from "@/app/api/utils/llm";
// TTS provider — swap providers here. Default: Google Gemini TTS.
// Uses TTS_API_KEY from project secrets.
//
// Gemini TTS returns RAW PCM (16-bit, mono, 24000 Hz). We chunk the script
// (max 2500 chars, never splitting a HOST_A:/HOST_B: line), call TTS per
// chunk, concatenate the PCM, wrap it in a 44-byte WAV header and upload as
// audio/wav.

const PRIMARY_TTS_MODEL = "gemini-3.8-flash-tts";
// Model ids checked against Google's model list (Nov 2026).
// Flash-Lite TTS is the cheaper 3.8 fallback.
const FALLBACK_TTS_MODEL = "gemini-3.8-flash-lite-tts";
const LEGACY_TTS_MODEL = "gemini-3.1-flash-tts-preview"; // older preview, last resort

const SAMPLE_RATE = 24000;
const CHUNK_MAX = 2500;

// Voice presets (Gemini prebuilt voices)
const VOICE_TR = "Kore";
const VOICE_EN = "Puck";
const VOICE_HOST_A = "Kore";
const VOICE_HOST_B = "Puck";

// Split script into chunks of max CHUNK_MAX chars on line breaks.
// Never splits a "HOST_A:" / "HOST_B:" line — chunks break between lines.
export function chunkScript(script: string, maxLen = CHUNK_MAX): string[] {
  const lines = script.split("\n");
  const chunks: string[] = [];
  let cur = "";
  for (const line of lines) {
    // If adding this line would exceed the limit, flush the current chunk first
    if (cur && cur.length + line.length + 1 > maxLen) {
      chunks.push(cur);
      cur = "";
    }
    // A single line longer than maxLen: hard-split it on sentence boundaries
    if (line.length > maxLen) {
      let rest = line;
      while (rest.length > maxLen) {
        let cut = rest.lastIndexOf(". ", maxLen);
        if (cut < maxLen * 0.5) cut = rest.lastIndexOf(" ", maxLen);
        if (cut <= 0) cut = maxLen;
        chunks.push(rest.slice(0, cut + 1));
        rest = rest.slice(cut + 1);
      }
      cur = rest;
    } else {
      cur += (cur ? "\n" : "") + line;
    }
  }
  if (cur.trim()) chunks.push(cur);
  return chunks.filter((c) => c.trim().length > 0);
}

// Wrap raw PCM (16-bit mono) in a 44-byte WAV header.
export function pcmToWav(
  pcm: Buffer,
  sampleRate = SAMPLE_RATE,
  channels = 1,
  bitsPerSample = 16
): Buffer {
  const dataLen = pcm.length;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataLen, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE((sampleRate * channels * bitsPerSample) / 8, 28); // byte rate
  header.writeUInt16LE((channels * bitsPerSample) / 8, 32); // block align
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataLen, 40);
  return Buffer.concat([header, pcm]);
}

async function callGeminiTts(
  text: string,
  speechConfig: object,
  instruction: string | null
): Promise<Buffer> {
  const apiKey = process.env.TTS_API_KEY;
  if (!apiKey) throw new Error("TTS_API_KEY is not set");

  const models = [PRIMARY_TTS_MODEL, FALLBACK_TTS_MODEL, LEGACY_TTS_MODEL];
  let lastError: Error | null = null;

  for (const model of models) {
    let res: Response | null = null;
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
            contents: [
              {
                parts: [
                  { text: instruction ? `${instruction}\n\n${text}` : text },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig,
            },
          }),
        }
      );
      if (!TEMPORARY_STATUSES.includes(res.status)) break;
    }
    if (!res) continue;

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      lastError = new Error(
        `Gemini TTS error ${res.status} (${model}): ${body.slice(0, 300)}`
      );
      // Unavailable model, or still overloaded after retries → try the next model
      if (
        model !== models[models.length - 1] &&
        [400, 403, 404, ...TEMPORARY_STATUSES].includes(res.status)
      )
        continue;
      throw lastError;
    }

    const data = await res.json();
    const part = data?.candidates?.[0]?.content?.parts?.find(
      (p: { inlineData?: unknown }) => p.inlineData
    );
    const base64 = part?.inlineData?.data;
    if (!base64) throw new Error("Gemini TTS returned no audio");
    return Buffer.from(base64, "base64"); // raw PCM
  }

  throw lastError || new Error("All TTS models failed");
}

// Single-speaker TTS. Returns MP3 buffer + duration in seconds.
export async function synthesizeSpeech(
  text: string,
  language: string
): Promise<{ mp3: Buffer; duration: number }> {
  // The voices speak every supported language; the language comes from the text.
  const voice = language === "en" ? VOICE_EN : VOICE_TR;
  const speechConfig = {
    voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
  };
  // No spoken-style instruction: the model sometimes read it aloud (in English) before
  // the text. The text is sent as it is; the prebuilt voice is already calm and clear.
  const instruction = null;

  const chunks = chunkScript(text);
  const pcmParts: Buffer[] = [];
  for (const chunk of chunks) {
    const pcm = await callGeminiTts(chunk, speechConfig, instruction);
    pcmParts.push(pcm);
  }
  const allPcm = Buffer.concat(pcmParts);
  return { mp3: pcmToMp3(allPcm, SAMPLE_RATE), duration: allPcm.length / (SAMPLE_RATE * 2) };
}

// Multi-speaker TTS for Podcast style. Script contains "HOST_A: ..." / "HOST_B: ..." lines.
// Returns MP3 buffer + duration in seconds.
export async function synthesizeDialogue(
  script: string,
  _language: string
): Promise<{ mp3: Buffer; duration: number }> {
  const speechConfig = {
    multiSpeakerVoiceConfig: {
      speakerVoiceConfigs: [
        {
          speaker: "HOST_A",
          voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_HOST_A } },
        },
        {
          speaker: "HOST_B",
          voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_HOST_B } },
        },
      ],
    },
  };

  const chunks = chunkScript(script);
  const pcmParts: Buffer[] = [];
  for (const chunk of chunks) {
    const pcm = await callGeminiTts(chunk, speechConfig, null);
    pcmParts.push(pcm);
  }
  const allPcm = Buffer.concat(pcmParts);
  return { mp3: pcmToMp3(allPcm, SAMPLE_RATE), duration: allPcm.length / (SAMPLE_RATE * 2) };
}
import { exportFetch as exportFetch } from "../../../lib/export-server-fetch";
import { pcmToMp3 } from "./mp3";
