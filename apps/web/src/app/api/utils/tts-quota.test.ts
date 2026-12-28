import { describe, expect, it } from "vitest";
import { quotaKind, retryDelayMs, nextPacificMidnight, dayUsedUp, markDayUsedUp, resetQuotaMemory } from "./tts-quota";

const minute = '{"error":{"code":429,"message":"You exceeded your current quota, please check your plan and billing details.","details":[{"violations":[{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel"}]},{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"37s"}]}}';
const day = minute.replace("PerMinute", "PerDay");

describe("Gemini voice limits", () => {
  it("tells the minute limit from the daily one", () => {
    expect(quotaKind(429, minute)).toBe("minute");
    expect(quotaKind(429, day)).toBe("day");
    expect(quotaKind(500, day)).toBeNull();
  });
  it("waits as long as Google says, within 5–60 s", () => {
    expect(retryDelayMs(minute)).toBe(37000);
    expect(retryDelayMs("{}")).toBe(20000);
    expect(retryDelayMs('"retryDelay": "300s"')).toBe(60000);
  });
  it("counts a used-up model out until midnight in California", () => {
    const now = Date.parse("2026-12-28T05:00:00Z"); // 21:00 the day before in Los Angeles
    expect(nextPacificMidnight(now)).toBe(Date.parse("2026-12-28T08:00:00Z"));
    resetQuotaMemory();
    markDayUsedUp("m", now);
    expect(dayUsedUp("m", now + 3600_000)).toBe(true);
    expect(dayUsedUp("m", Date.parse("2026-12-28T08:00:01Z"))).toBe(false);
    expect(dayUsedUp("other", now)).toBe(false);
  });
});
