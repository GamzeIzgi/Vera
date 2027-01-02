import { beforeEach, describe, expect, it, vi } from "vitest";
const calls: unknown[][] = [];
vi.mock("@/app/api/utils/sql", () => ({
  default: (_: TemplateStringsArray, ...values: unknown[]) => {
    calls.push(values);
    return Promise.resolve([]);
  },
}));
import { POST } from "./route";

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("https://x.test/api/count", { method: "POST", body: JSON.stringify(body), headers }));

describe("app steps", () => {
  beforeEach(() => void (calls.length = 0));
  it("raises a total with the step, version and country only", async () => {
    const r = await send({ step: "open", version: "1.0.6", user: "x" }, { "x-vercel-ip-country": "US" });
    expect(r.status).toBe(204);
    expect(calls).toEqual([["open", "1.0.6", "US"]]);
  });
  it("takes nothing else", async () => {
    for (const body of [{ step: "other", version: "1.0.6" }, { step: "open", version: "me@x.de" }, { step: "open" }, null]) {
      expect((await send(body)).status).toBe(400);
    }
    expect(calls).toEqual([]);
  });
});
