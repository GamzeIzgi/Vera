"use client";

// Vera — Player: plays parts in order, asks the server to prepare them when needed,
// speed, 15 s back/forward, resume where you left off.

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  api,
  fmtAllowance,
  fmtTime,
  friendlyError,
  modeLabel,
  Shell,
  Card,
  useUsage,
  type Mode,
} from "@/components/vera/shared";
import { useT } from "@/i18n/client";
import { PageView, pageAt, useListenPages } from "@/components/vera/PageView";

interface Segment {
  id: string;
  idx: number;
  title: string;
  audio_url: string | null;
  duration: number | null;
  status: "pending" | "generating" | "ready" | "error";
}

interface NarrationDetail {
  narration: { id: string; mode: Mode; style: string | null; status: string };
  segments: Segment[];
  progress: { segment_idx: number; position_seconds: number } | null;
}

const SPEEDS = [0.8, 1, 1.2, 1.5, 2];
// "Prepare all parts" (for the text download) works on this many parts at a time.
const PREPARE_AT_ONCE = 2;

export default function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const { t, tServer } = useT();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [segmentIdx, setSegmentIdx] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const resumedRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);
  const autoPlayRef = useRef(false);
  const requestedRef = useRef<Set<number>>(new Set());
  const [segErrors, setSegErrors] = useState<Record<number, string>>({});
  // Segments this tab is currently generating (shown as "preparing" with a timer).
  const [inFlight, setInFlight] = useState<Record<number, number>>({}); // idx -> start time
  const [now, setNow] = useState(() => Date.now());
  // When this tab's last request for a segment ended (to tell "server still working
  // after a gateway timeout" apart from "really stuck").
  const [lastEnd, setLastEnd] = useState<Record<number, number>>({});
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const q = useQuery({
    queryKey: ["narration", id],
    queryFn: () => api<NarrationDetail>(`/api/narrations/${id}`),
    enabled: !!id,
    refetchInterval: (query) => {
      const d = query.state.data as NarrationDetail | undefined;
      if (!d) return 3000;
      return d.segments.some(
        (s) => s.status === "pending" || s.status === "generating"
      )
        ? 4000
        : false;
    },
  });
  const refetch = q.refetch;
  const segments = q.data?.segments || [];
  const current = segments[segmentIdx];
  const audioUrl = current?.status === "ready" ? current.audio_url : null;
  // Page view: a summary's pages are known only once its parts are written.
  const listenPages = useListenPages(
    id,
    `${segments.length}-${
      q.data?.narration.mode === "read" ? "" : segments.filter((s) => s.status === "ready").length
    }`,
    segments.length > 0
  );
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const found = pageAt(
    current && listenPages?.parts.find((p) => p.idx === current.idx)?.pages,
    time / (duration || current?.duration || Infinity)
  );
  const page = found?.image && found.image !== failedImage ? found : null;

  // Resume once: jump to the saved segment/position.
  useEffect(() => {
    if (resumedRef.current || !q.data) return;
    resumedRef.current = true;
    const p = q.data.progress;
    if (p && p.segment_idx < q.data.segments.length) {
      setSegmentIdx(p.segment_idx);
      if (p.position_seconds > 1) pendingSeekRef.current = p.position_seconds;
    }
  }, [q.data]);

  // Ask the server to generate the current and the next segment.
  // force=true also restarts a segment stuck in "generating".
  // Set when the listener asked for the text: prepare every part, not only the next one.
  const [prepareAll, setPrepareAll] = useState(false);
  // Set when the plan's allowance of new audio is used up (from the server).
  const [limitMsg, setLimitMsg] = useState<string | null>(null);
  const requestGenerate = useCallback(
    (idx: number, force = false) => {
      if (requestedRef.current.has(idx)) return;
      requestedRef.current.add(idx);
      setInFlight((f) => ({ ...f, [idx]: Date.now() }));
      setSegErrors((e) => {
        const next = { ...e };
        delete next[idx];
        return next;
      });
      api<{ result: string; error: string | null }>(
        `/api/narrations/${id}/generate`,
        {
          method: "POST",
          body: JSON.stringify({ idx, force }),
        }
      )
        .then((r) => {
          if (r.result === "limit") {
            // Allowance used up: stop asking for new parts (they stay "pending").
            setLimitMsg(r.error || "Your listening time for this period is used up. Parts that are already made still play.");
            return;
          }
          setSegErrors((e) => {
            const next = { ...e };
            if (r.error) next[idx] = r.error;
            else delete next[idx];
            return next;
          });
        })
        .catch((err: Error) => {
          // 502/504/524: the gateway gave up waiting, but the server usually keeps
          // working and saves the result → keep polling instead of showing an error.
          if (/\((502|504|520|522|524)\)/.test(err.message)) return;
          setSegErrors((e) => ({ ...e, [idx]: err.message }));
        })
        .finally(async () => {
          // First the new list, then free to ask again (the old list still says "pending",
          // and the same part would be asked for again and again).
          await Promise.race([refetch(), new Promise((r) => setTimeout(r, 8000))]).catch(() => {});
          requestedRef.current.delete(idx);
          setInFlight((f) => {
            const next = { ...f };
            delete next[idx];
            return next;
          });
          setLastEnd((m) => ({ ...m, [idx]: Date.now() }));
        });
    },
    [id, refetch]
  );

  // lastEnd is a dependency so a segment that comes back "pending" after a step
  // (the LLM step returns "scripted"; TTS is the next call) is requested again even
  // when the polled data looks unchanged.
  useEffect(() => {
    if (limitMsg) return;
    for (const i of [segmentIdx, segmentIdx + 1]) {
      if (segments[i]?.status === "pending") requestGenerate(i);
    }
    // In order, one more. Not further: new audio counts towards the listening time.
    const nextReady = [segmentIdx, segmentIdx + 1].every((i) => segments[i]?.status === "ready");
    if (nextReady && segments[segmentIdx + 2]?.status === "pending") requestGenerate(segmentIdx + 2);
    if (!prepareAll) return;
    for (const s of segments) {
      if (requestedRef.current.size >= PREPARE_AT_ONCE) break;
      if (s.status === "pending") requestGenerate(s.idx);
    }
  }, [segments, segmentIdx, requestGenerate, lastEnd, limitMsg, prepareAll]);

  // ---- The text as a Word file: one file, when every part is ready ----
  const usage = useUsage().data;
  const [textBusy, setTextBusy] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const downloadText = async () => {
    setTextBusy(true);
    setTextError(null);
    try {
      const res = await fetch(`/api/narrations/${id}/text`, { credentials: "include" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `Error (${res.status})`);
      }
      const named = res.headers.get("content-disposition")?.match(/filename\*=UTF-8''([^;]+)/);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = named ? decodeURIComponent(named[1]) : "HeyVera.docx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setTextError(friendlyError(e, t("The text could not be downloaded")));
    } finally {
      setTextBusy(false);
    }
  };

  // Load a new audio source when the segment changes / becomes ready.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (!audioUrl) {
      a.removeAttribute("src");
      a.load();
      setTime(0);
      setDuration(0);
      return;
    }
    if (a.src !== audioUrl) {
      a.src = audioUrl;
      a.load();
    }
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = SPEEDS[speedIdx];
  }, [speedIdx, audioUrl]);

  // Save progress every 5 s.
  useEffect(() => {
    if (!id) return;
    const save = () => {
      const a = audioRef.current;
      if (!a || !audioUrl) return;
      void api("/api/playback", {
        method: "POST",
        body: JSON.stringify({
          narrationId: id,
          segmentIdx,
          positionSeconds: Math.floor(a.currentTime || 0),
        }),
      }).catch(() => {});
    };
    const t = setInterval(save, 5000);
    return () => {
      clearInterval(t);
      save();
    };
  }, [id, segmentIdx, audioUrl]);

  const onLoaded = () => {
    const a = audioRef.current;
    if (!a) return;
    a.playbackRate = SPEEDS[speedIdx];
    setDuration(a.duration || 0);
    if (pendingSeekRef.current != null) {
      a.currentTime = pendingSeekRef.current;
      pendingSeekRef.current = null;
    }
    if (autoPlayRef.current) {
      autoPlayRef.current = false;
      void a.play().catch(() => {});
    }
  };

  const onEnded = () => {
    if (segmentIdx < segments.length - 1) {
      autoPlayRef.current = true;
      setSegmentIdx(segmentIdx + 1);
    }
  };

  const toggle = () => {
    const a = audioRef.current;
    if (!a || !audioUrl) return;
    if (a.paused) void a.play().catch(() => {});
    else a.pause();
  };

  const seekBy = (s: number) => {
    const a = audioRef.current;
    if (a)
      a.currentTime = Math.max(
        0,
        Math.min((a.duration || 0) - 0.5, a.currentTime + s)
      );
  };

  // A segment marked "generating" that no request of this tab is working on was cut off
  // (e.g. page reloaded or the server time limit was hit) → offer a restart.
  const currentInFlight = inFlight[segmentIdx];
  const STUCK_AFTER_MS = 120_000;
  const endedAt = lastEnd[segmentIdx];
  const waitingOnServer =
    current?.status === "generating" &&
    currentInFlight === undefined &&
    endedAt !== undefined &&
    now - endedAt < STUCK_AFTER_MS;
  const stuck =
    current?.status === "generating" &&
    currentInFlight === undefined &&
    !waitingOnServer;
  const waitedSec = currentInFlight
    ? Math.floor((now - currentInFlight) / 1000)
    : 0;

  const goTo = (idx: number) => {
    autoPlayRef.current = playing;
    setSegmentIdx(idx);
  };

  const narration = q.data?.narration;
  const readyCount = segments.filter((s) => s.status === "ready").length;
  const generating = segments.some(
    (s) => s.status === "pending" || s.status === "generating"
  );

  const allReady = segments.length > 0 && readyCount === segments.length;
  const failed = segments.some((s) => s.status === "error");
  // Listening time the remaining parts will use, from the average of the ready ones.
  const readySeconds = segments.reduce((n, s) => n + (s.status === "ready" ? s.duration || 0 : 0), 0);
  const restSeconds = readyCount > 0 ? (readySeconds / readyCount) * (segments.length - readyCount) : 0;
  const restTime = restSeconds >= 60 ? ` ${t("Preparing the rest uses about {time} of your listening time.", { time: fmtAllowance(restSeconds) })}` : "";
  const textButton =
    "mt-3 rounded-xl border-2 border-[var(--c-line)] px-4 py-2.5 text-[14px] font-bold hover:bg-[var(--c-surface2)] disabled:opacity-50";

  return (
    <Shell back="/library" wide={!!page}>
      <audio
        ref={audioRef}
        preload="auto"
        onLoadedMetadata={onLoaded}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={onEnded}
      />

      {q.isLoading && <p className="text-[var(--c-muted)]">{t("Loading…")}</p>}
      {q.isError && (
        <p className="text-[var(--c-danger)]">{friendlyError(q.error, t("Something went wrong."))}</p>
      )}

      {narration && (
        <>
          <div className="text-[13px] text-[var(--c-muted)]">
            {modeLabel(narration.mode, narration.style)}
          </div>
          {generating && (
            <div className="text-[13px] text-[var(--c-warn)]">
              {t("preparing parts…")} ({readyCount}/{segments.length})
            </div>
          )}

          <div className={page ? "lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start lg:gap-6" : ""}>
          {page && (
            <div className="mt-4 lg:sticky lg:top-[78px]">
              <PageView page={page} onFail={setFailedImage} />
            </div>
          )}
          <div className="min-w-0">
          <Card className="mt-4 text-center">
            <div className="text-[22px] font-extrabold [overflow-wrap:anywhere]">
              {current?.title || "…"}
            </div>
            <div className="mt-1 text-[14px] text-[var(--c-muted)]">
              {t("Part {a}/{b}", { a: segmentIdx + 1, b: segments.length || 1 })} · {fmtTime(time)} /{" "}
              {fmtTime(duration || current?.duration)}
            </div>

            <input
              type="range"
              min={0}
              max={duration || 0}
              step={1}
              value={Math.min(time, duration || 0)}
              onChange={(e) => {
                if (audioRef.current)
                  audioRef.current.currentTime = Number(e.target.value);
              }}
              disabled={!audioUrl}
              className="mt-4 w-full accent-[#85CED1]"
            />

            {!audioUrl && current && limitMsg && (
              <div className="mt-3 rounded-xl bg-[var(--c-accent-soft)] p-3 text-left text-[14px] text-[var(--c-accent-soft-text)]">
                {tServer(limitMsg)}{" "}
                <a href="/account#plans" className="font-bold underline">
                  {t("See plans")}
                </a>
              </div>
            )}
            {!audioUrl && current && !limitMsg && (
              <div className="mt-3 text-[14px] text-[var(--c-warn)]">
                {current.status === "error"
                  ? t("This part could not be prepared.")
                  : waitingOnServer
                  ? t("Still preparing this part in the background. Waiting…")
                  : stuck
                  ? t("Preparing this part was interrupted.")
                  : `${t("Preparing this part…")} ${
                      waitedSec > 0 ? `(${waitedSec} s)` : ""
                    }`}
              </div>
            )}
            {!audioUrl && current && (current.status === "error" || stuck) && (
              <button
                onClick={() => requestGenerate(current.idx, true)}
                className="mt-3 rounded-xl bg-[#F5B759] px-5 py-2 text-[14px] font-bold text-[#0B0F14]"
              >
                ↻ {t("Try again")}
              </button>
            )}
            {!audioUrl &&
              current?.status === "error" &&
              segErrors[segmentIdx] && (
                <div className="mt-2 break-words rounded-lg bg-[var(--c-danger-soft)] p-3 text-left font-mono text-[12px] text-[var(--c-danger)]">
                  {t("Error")}: {tServer(segErrors[segmentIdx])}
                </div>
              )}

            <div className="mt-5 flex items-center justify-center gap-1.5 sm:gap-3">
              <button
                onClick={() =>
                  segmentIdx > 0 ? goTo(segmentIdx - 1) : seekBy(-9999)
                }
                aria-label={t("Previous part")}
                className="whitespace-nowrap rounded-xl bg-[var(--c-surface2)] px-3 py-3 text-[15px] sm:px-4"
              >
                ⏮
              </button>
              <button
                onClick={() => seekBy(-15)}
                className="whitespace-nowrap rounded-xl bg-[var(--c-surface2)] px-3 py-3 text-[15px] sm:px-4"
              >
                −15 s
              </button>
              <button
                onClick={toggle}
                aria-label={playing ? t("Pause") : t("Play")}
                disabled={!audioUrl}
                className="h-16 w-16 shrink-0 rounded-full bg-[#85CED1] text-[24px] font-bold text-[#0B0F14] disabled:opacity-40"
              >
                {playing ? "❚❚" : "▶"}
              </button>
              <button
                onClick={() => seekBy(15)}
                className="whitespace-nowrap rounded-xl bg-[var(--c-surface2)] px-3 py-3 text-[15px] sm:px-4"
              >
                +15 s
              </button>
              <button
                onClick={() =>
                  segmentIdx < segments.length - 1 && goTo(segmentIdx + 1)
                }
                aria-label={t("Next part")}
                className="whitespace-nowrap rounded-xl bg-[var(--c-surface2)] px-3 py-3 text-[15px] sm:px-4"
              >
                ⏭
              </button>
            </div>

            <button
              onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
              className="mt-4 rounded-lg px-3 py-1 text-[14px] font-bold text-[var(--c-muted)] hover:text-[var(--c-text)]"
            >
              {t("Speed {x}x", { x: SPEEDS[speedIdx] })}
            </button>
          </Card>

          {usage && segments.length > 0 && (
            <Card className="mt-4">
              <div className="text-[15px] font-bold">{t("Text as a Word file")}</div>
              {!usage.textDownload ? (
                <p className="mt-1 text-[14px] text-[var(--c-muted)]">
                  {t("Download the text with Plus or Pro.")}{" "}
                  <a href="/account#plans" className="font-bold underline">
                    {t("See plans")}
                  </a>
                </p>
              ) : allReady ? (
                <button onClick={() => void downloadText()} disabled={textBusy} className={textButton}>
                  {textBusy ? t("Downloading…") : t("Download text (Word)")}
                </button>
              ) : limitMsg ? (
                <p className="mt-1 text-[14px] text-[var(--c-muted)]">
                  {tServer(limitMsg)}{" "}
                  <a href="/account#plans" className="font-bold underline">
                    {t("See plans")}
                  </a>
                </p>
              ) : prepareAll ? (
                <p className="mt-1 text-[14px] text-[var(--c-muted)]">
                  {failed
                    ? `${t("A part could not be prepared")} (${readyCount}/${segments.length}). ${t("Open the part marked with a red sign and tap Try again.")}`
                    : t("{a} of {b} parts are ready. Keep this page open.", { a: readyCount, b: segments.length })}
                </p>
              ) : (
                <>
                  <p className="mt-1 text-[14px] text-[var(--c-muted)]">
                    {t("You can download it when all parts are ready ({a} of {b}).", { a: readyCount, b: segments.length })}
                    {restTime}
                  </p>
                  <button onClick={() => setPrepareAll(true)} className={textButton}>
                    {t("Prepare all")}
                  </button>
                </>
              )}
              {textError && <p className="mt-2 text-[14px] text-[var(--c-danger)]">{textError}</p>}
            </Card>
          )}

          <h2 className="mt-7 mb-1 text-[16px] font-bold text-[var(--c-muted)]">
            {t("Parts")}
          </h2>
          <p className="mb-3 text-[13px] text-[var(--c-muted)]">
            {t("Tap a part to listen to it.")}
          </p>
          <div className="flex flex-col gap-2">
            {segments.map((s) => {
              const active = s.idx === segmentIdx;
              const icon =
                s.status === "ready"
                  ? "✓"
                  : s.status === "error"
                  ? "!"
                  : s.status === "generating"
                  ? "…"
                  : "○";
              const color =
                s.status === "ready"
                  ? "text-[var(--c-ok)]"
                  : s.status === "error"
                  ? "text-[var(--c-danger)]"
                  : "text-[var(--c-warn)]";
              return (
                <button
                  key={s.id}
                  onClick={() => goTo(s.idx)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-4 text-left transition-colors ${
                    active
                      ? "border-[#85CED1] bg-[var(--c-accent-soft)]"
                      : "border-transparent bg-[var(--c-surface)] hover:border-[var(--c-line)] hover:bg-[var(--c-surface2)]"
                  }`}
                >
                  <span className={`w-5 text-center font-bold ${color}`}>
                    {icon}
                  </span>
                  <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{s.title}</span>
                  {active && (
                    <span className="rounded-md bg-[#85CED1] px-2 py-0.5 text-[11px] font-bold text-[#0B0F14]">
                      {playing ? t("PLAYING") : t("SELECTED")}
                    </span>
                  )}
                  <span className="text-[13px] text-[var(--c-muted)]">
                    {s.status === "ready"
                      ? fmtTime(s.duration)
                      : s.status === "error"
                      ? t("Error")
                      : s.status === "generating"
                      ? t("Preparing")
                      : t("Queued")}
                  </span>
                </button>
              );
            })}
          </div>
          </div>
          </div>
        </>
      )}
    </Shell>
  );
}