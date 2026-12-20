import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { docxFileName, textDocx } from "./text-docx";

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
    expect(docxFileName('Rapor: "2027"/Q1.pdf', "Summary")).toBe("Rapor 2027 Q1 - Summary.docx");
    expect(docxFileName("???", "Text")).toBe("HeyVera - Text.docx");
  });
});
