"use client";

// Vera — the page being heard, next to the player (same as the iPhone app).
// Computer: the whole page, large. Phone: full width, and the view follows the voice.
// Tap it for the whole page. PDFs and photos only (see api/utils/part-pages.ts).

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/components/vera/shared";
import { useT } from "@/i18n/client";

interface PageSpan {
  page: number;
  image: string;
  from: number;
  fill: number;
}

/** Pages of a listen. `partsKey` changes when a summary gets its parts. */
export function useListenPages(id: string | undefined, partsKey: string, enabled: boolean) {
  return useQuery({
    queryKey: ["narration-pages", id, partsKey],
    queryFn: () => api<{ parts: { idx: number; pages: PageSpan[] }[] }>(`/api/narrations/${id}/pages`),
    enabled: !!id && enabled,
    staleTime: Infinity,
    // Until the answer for newly ready parts is there, the old one stays (no flash).
    placeholderData: (old, query) => (query?.queryKey[1] === id ? old : undefined),
    retry: 1,
  }).data;
}

/** The page at `position` (0–1 of the part) and how far down that page the audio is. */
export function pageAt(pages: PageSpan[] | undefined, position: number) {
  if (!pages?.length || position < pages[0].from) return null;
  let i = 0;
  while (i + 1 < pages.length && pages[i + 1].from <= position) i++;
  const end = pages[i + 1]?.from ?? 1;
  const within = Math.min(1, Math.max(0, (position - pages[i].from) / Math.max(0.001, end - pages[i].from)));
  return { ...pages[i], next: pages[i + 1]?.image || null, within };
}

export function PageView({
  page,
  onFail,
}: {
  page: NonNullable<ReturnType<typeof pageAt>>;
  onFail: (image: string) => void;
}) {
  const { t } = useT();
  const box = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [size, setSize] = useState({ box: 0, img: 0 });
  const img = useRef<HTMLImageElement>(null);

  // The next page is fetched early, so it is there when the voice gets to it.
  useEffect(() => {
    if (page.next) new Image().src = page.next;
  }, [page.next]);

  const measure = () =>
    setSize({ box: box.current?.clientHeight ?? 0, img: img.current?.offsetHeight ?? 0 });
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // Keeps the line being heard near the middle, and never goes past the page's text.
  const textEnd = size.img * page.fill;
  const shift = Math.round(
    Math.max(0, Math.min(textEnd * page.within - size.box / 2, textEnd + 24 - size.box, size.img - size.box))
  );

  return (
    <>
      <button
        ref={box}
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-label={`${t("Page {n}", { n: page.page })}. ${t("Show the whole page")}`}
        className="relative block h-[min(300px,36vh)] w-full cursor-zoom-in overflow-hidden rounded-2xl bg-white lg:h-auto"
      >
        <img
          ref={img}
          src={page.image}
          alt=""
          onLoad={measure}
          onError={() => onFail(page.image)}
          style={{ transform: `translateY(-${shift}px)` }}
          className="block w-full transition-transform duration-700 motion-reduce:transition-none lg:max-h-[calc(100vh-130px)] lg:object-contain"
        />
        <span className="absolute right-3 bottom-3 rounded-full bg-[rgba(13,19,34,0.82)] px-3 py-1 text-[12px] font-bold text-white">
          {t("Page {n}", { n: page.page })}
        </span>
      </button>

      <dialog
        ref={dialog}
        onClick={() => dialog.current?.close()}
        className="m-auto max-h-[96vh] max-w-[96vw] overflow-auto rounded-xl bg-white p-0 backdrop:bg-black/80"
      >
        <button
          type="button"
          aria-label={t("Close")}
          className="sticky top-2 left-full z-10 mr-2 grid h-10 w-10 place-items-center rounded-full bg-[rgba(13,19,34,0.82)] text-[18px] text-white"
        >
          ✕
        </button>
        <img src={page.image} alt={t("Page {n}", { n: page.page })} className="-mt-10 block w-[min(1100px,96vw)]" />
      </dialog>
    </>
  );
}
