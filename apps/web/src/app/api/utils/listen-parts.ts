// The parts of a Read/Explain listen, cut from the document's text when it is created.
import { renderImages } from "./images";
import { filterSectionsByPages, splitByPages, stripPageMarkers } from "./pages";
import { forListening } from "./references";
import {
  EXPLAIN_PAGE_HARD_MAX,
  EXPLAIN_PART_MAX_CHARS,
  PART_MAX_CHARS,
  splitIntoParts,
  visualsOn,
} from "./narrate";

export interface PartDraft {
  text: string; // with its page and image markers
  sectionTitle: string;
}

export function partDrafts(
  allSections: { title: string; content: string }[],
  opts: {
    fileType: string;
    mode: "read" | "explain";
    describe: boolean | null;
    pageList: number[] | null;
  }
): PartDraft[] {
  const { fileType, mode, describe, pageList } = opts;
  const selected = filterSectionsByPages(allSections, pageList);
  // PDFs: footnotes, reference lists and page headers are not read out.
  const sections = fileType === "pdf" ? forListening(selected) : selected;
  const imagesOn = visualsOn(mode, describe);
  const drafts: PartDraft[] = [];
  let carryPage = 0;
  for (const sec of sections) {
    // Explain: smaller parts so the written script fits one TTS call
    // (podcast/"full" scripts can be longer than the source). Parts follow page
    // boundaries; in Explain a page up to EXPLAIN_PAGE_HARD_MAX stays whole, so the
    // explanation of one page isn't cut in the middle.
    const max = mode === "explain" ? EXPLAIN_PART_MAX_CHARS : PART_MAX_CHARS;
    const split = splitByPages(
      sec.content || "",
      max,
      mode === "explain" ? EXPLAIN_PAGE_HARD_MAX : max,
      splitIntoParts,
      carryPage
    );
    carryPage = split.lastPage;
    for (const part of split.parts) {
      // A part with nothing to say (e.g. only a picture while visuals are off) is skipped.
      const text = stripPageMarkers(part);
      const keep = imagesOn ? text.trim() !== "" : renderImages(text, "strip").trim() !== "";
      // A PDF's section titles are guesses too (chart rows in older uploads): not used.
      const sectionTitle = fileType === "pdf" ? "" : sec.title;
      if (keep) drafts.push({ text: part, sectionTitle });
    }
  }
  return drafts;
}
