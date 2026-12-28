import { describe, expect, it, vi } from "vitest";
const sent: unknown[] = [];
let recent = false;
vi.mock("./sql", () => ({ default: vi.fn(async (q: TemplateStringsArray) => (q.join("").includes("INSERT") && !recent ? [1] : [])) }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async (e: unknown) => sent.push(e)) }));
import { BUSY_MESSAGE, listenerMessage, warnOwnerIfNeeded } from "./ai-errors";

const credits = new Error('Gemini LLM error 402 (gemini-3.8-flash): {"error":{"code":402,"message":"Your prepayment credits are depleted."}}');
describe("AI errors", () => {
  it("never shows Google's answer to listeners", () => {
    expect(listenerMessage(credits)).toBe(BUSY_MESSAGE);
    expect(listenerMessage(new Error("Gemini TTS error 429 (x): busy"))).toBe(BUSY_MESSAGE);
    expect(listenerMessage(new Error("Audio upload failed: x"))).toBe("Audio upload failed: x");
  });
  it("warns the owner about credits once, not about a busy service", async () => {
    await warnOwnerIfNeeded(new Error("Gemini TTS error 429 (x): busy"));
    expect(sent).toHaveLength(0);
    await warnOwnerIfNeeded(credits);
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).toContain("credits used up");
    recent = true;
    await warnOwnerIfNeeded(credits);
    expect(sent).toHaveLength(1);
  });
  it("calls a limit a limit, and warns only when every voice model is out for the day", async () => {
    recent = false;
    sent.length = 0;
    await warnOwnerIfNeeded(new Error('Gemini TTS error 429 (gemini-3.1-flash-tts-preview): {"message":"You exceeded your current quota, please check your plan and billing details."}'));
    expect(sent).toHaveLength(0);
    await warnOwnerIfNeeded(new Error("Gemini TTS error 429 (all models, daily limit): x"));
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).toContain("voice limit reached for today");
    expect(JSON.stringify(sent[0])).not.toContain("refused");
  });
});
