import { describe, expect, it, vi } from "vitest";
vi.mock("@/app/api/utils/sql", () => ({ default: vi.fn() }));
import { LANGS } from "@/i18n/core";
import { requestLang } from "./email-lang";
import { trialEmail, type TrialEmailKind } from "./trial-emails";
import { welcomeEmail } from "./welcome-email";

const user = { id: "u1", email: "anna@example.com", name: "Anna <b>Meyer" };

describe("emails", () => {
  it("are complete in every language", () => {
    const subjects = new Set<string>();
    for (const [lang] of LANGS) {
      const all = [
        welcomeEmail(user, lang),
        ...(["trial_tips", "trial_ending", "trial_ended"] as TrialEmailKind[]).map((k) =>
          trialEmail(k, user, { listened: true, remainingSeconds: 6000, lang })
        ),
        trialEmail("trial_tips", user, { listened: false, remainingSeconds: 0, lang }),
      ];
      for (const m of all) {
        subjects.add(m.subject);
        for (const s of [m.subject, m.html, m.text]) expect(s).not.toMatch(/\{\w+\}|\*\*|undefined/);
        expect(m.html).toContain("Anna");
      }
      expect(all[2].text).toContain("40");
      expect(all[1].text).toContain("/api/email/unsubscribe?u=u1");
    }
    expect(subjects.size).toBe(50);
  });
  it("use the app's language, then the chosen one, then the browser's", () => {
    const h = (o: Record<string, string>) => requestLang(new Headers(o));
    expect(h({ "x-vera-lang": "pl", cookie: "vera-lang=de", "accept-language": "fr" })).toBe("pl");
    expect(h({ cookie: "a=b; vera-lang=de", "accept-language": "fr" })).toBe("de");
    expect(h({ "x-vera-lang": "xx", "accept-language": "tr-TR,tr;q=0.9" })).toBe("tr");
    expect(requestLang(undefined)).toBe("en");
  });
});
