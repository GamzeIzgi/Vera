// The text of a listen as a Word file (.docx). A .docx is a zip of a few XML files; this
// writes the minimum: a title, a line about the listen, part headings and paragraphs.

import JSZip from "jszip";

export interface TextPart {
  title: string | null; // null = no heading of its own
  text: string;
}

// XML 1.0 allows no control characters except tab and line breaks; Word refuses the file.
function esc(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/\p{Cs}/gu, "") // half an emoji
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const run = (text: string, bold = false) =>
  `<w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;

const para = (runs: string, style?: string) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${runs}</w:p>`;

// One paragraph per line; podcast lines start with the speaker's name in bold.
function paragraphs(text: string): string {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const host = l.match(/^HOST_([AB]):\s*(.*)$/);
      return host ? para(run(`Host ${host[1]}: `, true) + run(host[2])) : para(run(l));
    })
    .join("");
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

const style = (id: string, name: string, ppr: string, rpr: string) =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;

export async function textDocx(doc: {
  title: string;
  subtitle: string;
  language: string;
  parts: TextPart[];
}): Promise<Buffer> {
  const body = [
    para(run(doc.title), "Title"),
    para(run(doc.subtitle), "Subtitle"),
    ...doc.parts.map((p) => (p.title ? para(run(p.title), "Heading1") : "") + paragraphs(p.text)),
  ].join("");
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`
  );
  zip.file(
    "_rels/.rels",
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  );
  zip.file(
    "word/styles.xml",
    `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:lang w:val="${esc(doc.language)}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${
      style("Title", "Title", '<w:spacing w:after="60" w:line="240" w:lineRule="auto"/>', '<w:b/><w:sz w:val="40"/>') +
      style("Subtitle", "Subtitle", '<w:spacing w:after="320"/>', '<w:color w:val="5B6472"/><w:sz w:val="20"/>') +
      style("Heading1", "heading 1", '<w:keepNext/><w:spacing w:before="320" w:after="100"/><w:outlineLvl w:val="0"/>', '<w:b/><w:color w:val="1F6B70"/><w:sz w:val="28"/>')
    }</w:styles>`
  );
  zip.file(
    "word/document.xml",
    `${XML}<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// When the file was downloaded, in the listener's time zone (UTC, and said so, when it is
// unknown): for the document, and for the file name (no colon, sorts by date).
export function downloadStamp(
  now: Date,
  timeZone: string | null
): { text: string; file: string } {
  let zone = timeZone || "UTC";
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
  } catch {
    zone = "UTC";
  }
  const p: Record<string, string> = {};
  for (const { type, value } of new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now))
    p[type] = value;
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  return {
    text: `${day}, ${p.hour}:${p.minute}${zone === "UTC" ? " UTC" : ""}`,
    file: `${p.year}-${p.month}-${p.day} ${p.hour}.${p.minute}`,
  };
}

// "Rapor: 2027/Q1" + "Summary" → "Rapor 2027 Q1 - Summary - 2026-12-20 14.43.docx"
export function docxFileName(title: string, kind: string, stamp: string): string {
  const base = title
    .replace(/\.(pdf|docx?|pptx?|txt|md|rtf)$/i, "")
    .replace(/[^\p{L}\p{N}\p{M} ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${[...base].slice(0, 80).join("").trim() || "HeyVera"} - ${kind} - ${stamp}.docx`;
}
