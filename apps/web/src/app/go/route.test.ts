import { describe, expect, it, vi } from "vitest";
vi.mock("@/components/landing/appStore", () => ({ APP_STORE_URL: "https://apps.apple.com/app/id6843930394" }));
import { GET } from "./route";

const go = (ua: string, q = "") => GET(new Request(`https://heyvera.live/go${q}`, { headers: { "user-agent": ua } }));
describe("/go", () => {
  it("sends iPhones to the App Store, others to the website", () => {
    expect(go("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram 350").headers.get("location")).toBe("https://apps.apple.com/app/id6843930394");
    expect(go("Mozilla/5.0 (Linux; Android 15) TikTok", "?src=tiktok").headers.get("location")).toBe("https://heyvera.live/?utm_source=tiktok&utm_medium=social");
    expect(go("Mozilla/5.0 (Windows NT 10.0)", "?src=<x>").headers.get("location")).toBe("https://heyvera.live/?utm_source=x&utm_medium=social");
  });
});
