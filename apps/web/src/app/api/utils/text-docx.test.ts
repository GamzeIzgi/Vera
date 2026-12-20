import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { docxFileName, downloadStamp, textDocx } from "./text-docx";

describe("textDocx", () => {
  it("writes valid XML with the text, headings and speakers", async () => {
    const file = await textDocx({
      title: "Şirket & <Rapor>",
      subtitle: "Summary · Turkish",
      language: "tr",
      parts: [
        { title: "İlk bölüm", text: "Çok \u0007güzel.\n\nİkinci satır." },
        { title: null, text: "HOST_A: Merhaba!\nHOST_B: Selam \uD800 & hoş geldin." },
      ],
    });
    const zip = await JSZip.loadAsync(file);
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(new DOMParser().parseFromString(xml, "application/xml").querySelector("parsererror")).toBeNull();
    expect(xml).toContain("Şirket &amp; &lt;Rapor&gt;");
    expect(xml).toContain("Çok güzel.");
    expect(xml).toContain("Host A: ");
    expect(xml).not.toContain("HOST_");
    expect(xml.match(/"Heading1"/g)).toHaveLength(1);
  });
  it("makes a file name any system accepts", () => {
    expect(docxFileName('Rapor: "2027"/Q1.pdf', "Summary", "2026-12-20 14.43")).toBe("Rapor 2027 Q1 - Summary - 2026-12-20 14.43.docx");
    expect(docxFileName("???", "Text", "2026-12-20 14.43")).toBe("HeyVera - Text - 2026-12-20 14.43.docx");
  });
  it("dates the file in the listener's time zone", () => {
    const now = new Date("2026-12-20T22:30:00Z");
    expect(downloadStamp(now, "Europe/Berlin")).toEqual({ text: "20 December 2026, 23:30", file: "2026-12-20 23.30" });
    expect(downloadStamp(now, "Europe/Istanbul")).toEqual({ text: "21 December 2026, 01:30", file: "2026-12-21 01.30" });
    expect(downloadStamp(now, "nonsense").text).toBe("20 December 2026, 22:30 UTC");
    expect(downloadStamp(now, null).file).toBe("2026-12-20 22.30");
  });
});
