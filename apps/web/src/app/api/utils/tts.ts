import {
  TEMPORARY_STATUSES,
  RETRY_DELAYS_MS,
  sleep,
} from "@/app/api/utils/llm";
import { pcmFromAnswer } from "./tts-audio";
import { quotaKind, retryDelayMs, dayUsedUp, markDayUsedUp } from "./tts-quota";
import { sliceScript, voiceSlices, joinSlices } from "./speech-slices";
import { heardTimes, type Heard } from "./heard";
// TTS provider — swap providers here. Default: Google Gemini TTS.
// Uses TTS_API_KEY from project secrets.
//
// Gemini TTS returns 16-bit mono 24000 Hz sound (a WAV file since 3.8, raw PCM before;
// tts-audio.ts takes the samples out of either). The script is cut into slices
// that are voiced at the same time (speech-slices.ts); the joined PCM becomes one MP3.

const PRIMARY_TTS_MODEL = "gemini-3.8-flash-tts";
// Model ids checked against Google's model list (Nov 2026).
// Flash-Lite TTS is the cheaper 3.8 fallback.
const FALLBACK_TTS_MODEL = "gemini-3.8-flash-lite-tts";
const LEGACY_TTS_MODEL = "gemini-3.1-flash-tts-preview"; // older preview, last resort

/** An MP3, its length in seconds, and when each place of the script is heard (heard.ts). */
export type Speech = { mp3: Buffer; duration: number; heard: Heard };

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
  const deadline = Date.now() + 100_000;

  const ask = (model: string) =>
    exportFetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: instruction ? `${instruction}\n\n${text}` : text }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig },
      }),
    });

  // Each model has its own limits. When one is full for this minute, the next one is
  // tried at once; when all are, we wait as long as Google says and go round again.
  for (let round = 0; round < 4; round++) {
    let wait = Infinity;
    for (const model of models) {
      if (dayUsedUp(model)) continue;
      let res = await ask(model);
      // Overloaded (not a limit): one short retry of the same model.
      if ([500, 502, 503, 504].includes(res.status)) {
        await sleep(RETRY_DELAYS_MS[0]);
        res = await ask(model);
      }
      if (res.ok) {
        const data = await res.json();
        const part = data?.candidates?.[0]?.content?.parts?.find(
          (p: { inlineData?: unknown }) => p.inlineData
        );
        const base64 = part?.inlineData?.data;
        if (!base64) throw new Error("Gemini TTS returned no audio");
        return pcmFromAnswer(Buffer.from(base64, "base64"), SAMPLE_RATE);
      }
      const body = await res.text().catch(() => "");
      const quota = quotaKind(res.status, body);
      if (quota === "day") markDayUsedUp(model);
      if (quota === "minute") wait = Math.min(wait, retryDelayMs(body));
      lastError = new Error(
        `Gemini TTS error ${res.status} (${model}${quota === "day" ? ", daily limit" : ""}): ${body.slice(0, 300)}`
      );
      console.warn(`[timing] TTS model ${model} answered ${res.status}${quota ? ` (${quota} limit)` : ""}`);
      if (quota || [400, 403, 404, ...TEMPORARY_STATUSES].includes(res.status)) continue;
      throw lastError;
    }
    if (models.every((m) => dayUsedUp(m))) {
      throw new Error(`Gemini TTS error 429 (all models, daily limit): ${lastError?.message ?? ""}`.slice(0, 600));
    }
    if (wait === Infinity || Date.now() + wait > deadline) break;
    console.warn(`[timing] TTS limit for this minute, waiting ${wait} ms`);
    await sleep(wait);
  }

  throw lastError || new Error("All TTS models failed");
}

async function voiceScript(
  script: string,
  dialogue: boolean,
  speechConfig: object,
  instruction: string | null
): Promise<Speech> {
  // A slice without a place to cut can still be too long for one call → chunkScript.
  const slices = sliceScript(script, dialogue).flatMap((s) => chunkScript(s));
  const t0 = Date.now();
  const pcmParts = await voiceSlices(slices, (s) => callGeminiTts(s, speechConfig, instruction));
  const t1 = Date.now();
  const { pcm, places } = joinSlices(pcmParts, SAMPLE_RATE);
  const duration = pcm.length / (SAMPLE_RATE * 2);
  const mp3 = pcmToMp3(pcm, SAMPLE_RATE);
  console.log(
    `[timing] speech ${t1 - t0} ms, mp3 ${Date.now() - t1} ms, slices ${slices.length}, audio ${Math.round(duration)} s`
  );
  // Only for the page view: a listen must never fail because of it.
  let heard: Heard = [];
  try {
    heard = heardTimes(script, slices.map((text, k) => ({ text, ...places[k] })), pcm, SAMPLE_RATE);
  } catch (e) {
    console.warn("Times of the script not found", e);
  }
  return { mp3, duration, heard };
}

// Single-speaker TTS. Returns MP3 buffer + duration in seconds.
export async function synthesizeSpeech(
  text: string,
  language: string
): Promise<Speech> {
  // The voices speak every supported language; the language comes from the text.
  const voice = language === "en" ? VOICE_EN : VOICE_TR;
  const speechConfig = {
    voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
  };
  // No spoken-style instruction: the model sometimes read it aloud (in English) before
  // the text. The text is sent as it is; the prebuilt voice is already calm and clear.
  const instruction = null;

  return voiceScript(text, false, speechConfig, instruction);
}

// Multi-speaker TTS for Podcast style. Script contains "HOST_A: ..." / "HOST_B: ..." lines.
// Returns MP3 buffer + duration in seconds.
export async function synthesizeDialogue(
  script: string,
  _language: string
): Promise<Speech> {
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

  return voiceScript(script, true, speechConfig, null);
}
import { exportFetch as exportFetch } from "../../../lib/export-server-fetch";
import { pcmToMp3 } from "./mp3";
