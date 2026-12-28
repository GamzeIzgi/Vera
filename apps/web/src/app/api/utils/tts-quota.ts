// Gemini's limits for the voice models: requests per minute and per day, for each model.
// A 429 says which one ran out. Per minute: another model, or the same one a little
// later, still works. Per day: that model is done until midnight Pacific time.

export type QuotaKind = "minute" | "day";

export function quotaKind(status: number, body: string): QuotaKind | null {
  if (status !== 429) return null;
  return /PerDay|per day|daily/i.test(body) ? "day" : "minute";
}

// Google's answer says how long to wait ("retryDelay": "37s"). Kept between 5 and 60 s.
export function retryDelayMs(body: string): number {
  const m = body.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
  const s = m ? Number(m[1]) : 20;
  return Math.round(Math.min(60, Math.max(5, s)) * 1000);
}

// The next midnight in Los Angeles, when the daily limits start again.
export function nextPacificMidnight(now = Date.now()): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(now))
      .map((p) => [p.type, p.value])
  );
  const passed = ((Number(parts.hour) % 24) * 3600 + Number(parts.minute) * 60 + Number(parts.second)) * 1000;
  return now - passed + 86400_000;
}

// Models whose daily limit is used up, while this server instance lives.
const usedUp = new Map<string, number>();
export const dayUsedUp = (model: string, now = Date.now()) => (usedUp.get(model) ?? 0) > now;
export const markDayUsedUp = (model: string, now = Date.now()) => usedUp.set(model, nextPacificMidnight(now));
export const resetQuotaMemory = () => usedUp.clear();
