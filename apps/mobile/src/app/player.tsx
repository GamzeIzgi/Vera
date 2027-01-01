/**
 * Player — plays the parts in order, asks the server to prepare them when needed
 * (same rules as the website player), speed, 15 s back/forward, resume, lock screen.
 */
import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, Alert, Share } from 'react-native';
import { useLocalSearchParams, Stack, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Gauge,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Circle,
  Download,
  FileText,
  Smartphone,
  Plane,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { useRequireAuth } from '@/utils/auth/useAuth';
import { useTheme } from '@/utils/theme';
import {
  api,
  fmtAllowance,
  fmtTime,
  isNoConnection,
  listenLabel,
  MODE_INFO,
  niceTitle,
  showLabel,
  useUsage,
  type Mode,
} from '@/utils/vera';
import { Header } from '@/components/ui';
import { SeekBar } from '@/components/SeekBar';
import { PageView, pageAt, useListenPages } from '@/components/PageView';
import { downloadListen, localPartUri, useDownloads } from '@/utils/downloads';
import { Directory, File, Paths } from 'expo-file-system';
import { noteListened } from '@/utils/review';
import { downloadText } from '@/utils/textFile';
import { t, tServer, useLang } from '@/i18n';

const SPEEDS = [0.8, 1.0, 1.2, 1.5, 2.0];
// A part still "generating" this long after our last request ended was cut off.
const STUCK_AFTER_MS = 120_000;
// A ready part whose audio hasn't loaded after this long is fetched to the phone first.
const LOAD_FALLBACK_MS = 10_000;
// "Prepare all parts" (for the text) works on this many parts at a time.
const PREPARE_AT_ONCE = 2;

interface Segment {
  id: string;
  idx: number;
  title: string;
  audio_url: string | null;
  duration: number | null;
  status: 'pending' | 'generating' | 'ready' | 'error';
}

interface NarrationDetail {
  narration: {
    id: string;
    documentId?: string;
    mode: Mode;
    style: string | null;
    status: string;
    document_title?: string;
  };
  segments: Segment[];
  progress: { segment_idx: number; position_seconds: number } | null;
}

export default function PlayerScreen() {
  useLang((s) => s.lang); // drawn again when the language changes
  const { narrationId } = useLocalSearchParams<{ narrationId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const queryClient = useQueryClient();
  const { isAuthenticated, isReady } = useRequireAuth();

  const [segmentIdx, setSegmentIdx] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(1);
  const resumedRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);
  const [autoPlayNext, setAutoPlayNext] = useState(false);

  const q = useQuery({
    queryKey: ['narration', narrationId],
    queryFn: () => api<NarrationDetail>(`/api/narrations/${narrationId}`),
    enabled: !!narrationId && !!isAuthenticated,
    refetchInterval: (query) => {
      const d = query.state.data as NarrationDetail | undefined;
      if (!d) return query.state.error ? 15000 : 3000;
      return d.segments.some((s) => s.status === 'pending' || s.status === 'generating') ? 4000 : false;
    },
  });
  const refetch = q.refetch;

  // Saved on the phone: play from the files, and without a connection use the saved list.
  const loadDownloads = useDownloads((st) => st.load);
  useEffect(() => {
    void loadDownloads();
  }, [loadDownloads]);
  const saved = useDownloads((st) => (narrationId ? st.items[narrationId] : undefined));
  const dlProgress = useDownloads((st) => (narrationId ? st.progress[narrationId] : undefined));
  const removeDownload = useDownloads((st) => st.remove);
  // Also when the connection goes while the player is open: the saved copy just plays on.
  const offline = q.isError && !!saved && (!q.data || isNoConnection(q.error));

  const data: NarrationDetail | undefined = useMemo(() => {
    if (q.data) return q.data;
    if (!saved) return undefined;
    const [mode] = (Object.keys(MODE_INFO) as Mode[]).filter((m) => saved.label.startsWith(MODE_INFO[m].name));
    return {
      narration: {
        id: saved.narrationId,
        mode: mode ?? 'read',
        style: saved.label.includes('Podcast') ? 'podcast' : null,
        status: 'ready',
        document_title: saved.documentTitle,
      },
      segments: saved.parts.map((p) => ({
        id: String(p.idx),
        idx: p.idx,
        title: p.title,
        audio_url: null,
        duration: p.duration,
        status: 'ready' as const,
      })),
      progress: null,
    };
  }, [q.data, saved]);
  const narration = data?.narration;
  const segments: Segment[] = useMemo(() => data?.segments || [], [data]);
  const current = segments[segmentIdx];
  // Page view: a summary's pages are known only once its parts are written.
  const listenPages = useListenPages(
    narrationId,
    `${segments.length}-${narration?.mode === 'read' ? '' : segments.filter((s) => s.status === 'ready').length}`,
    !!q.data && segments.length > 0
  );
  const localUri = current ? localPartUri(saved, current.idx) : null;
  // Streaming fallback: a part that would not load is downloaded to the cache and played
  // from there. loadKey > 0 forces a fresh player (Try again).
  const [cachedUris, setCachedUris] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const cacheKey = current ? `${narrationId}-${current.idx}` : '';
  const audioUri =
    localUri ?? cachedUris[cacheKey] ?? (current?.status === 'ready' ? current.audio_url : null);

  // Background / lock-screen audio
  useEffect(() => {
    Promise.resolve(
      setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix',
      })
    ).catch(() => {});
  }, []);

  const sourceUri =
    audioUri && loadKey > 0 && /^https?:/i.test(audioUri)
      ? `${audioUri}${audioUri.includes('?') ? '&' : '?'}r=${loadKey}`
      : audioUri;
  const player = useAudioPlayer(sourceUri ? { uri: sourceUri } : null);
  // Just after a part changes, the hook still gives the LAST status of the part before
  // (finished, 1:12 of 1:12). Until the new player reports, its own status is used.
  const reported = useAudioPlayerStatus(player);
  const status = reported.id === player.id ? reported : player.currentStatus;

  // A part that is ready but doesn't load (streaming refused or stalled): download it
  // and play the file; if that fails too, say so instead of a silent Play button.
  const currentIdx = current?.idx;
  useEffect(() => {
    setLoadError(null);
    if (!audioUri || status.isLoaded || currentIdx === undefined) return;
    const remote = /^https?:/i.test(audioUri);
    // Set when the stream loads after all or the part changes: a late download must not
    // swap the source of audio that is already playing, or show its error on another part.
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!remote) {
        setLoadError(t('This part could not be played on this phone.'));
        return;
      }
      try {
        const dir = new Directory(Paths.cache, 'parts');
        dir.create({ intermediates: true, idempotent: true });
        const f = new File(dir, `${cacheKey}.mp3`);
        if (!f.exists) await File.downloadFileAsync(audioUri, f, { idempotent: true });
        if (!cancelled) setCachedUris((m) => ({ ...m, [cacheKey]: f.uri }));
      } catch (e) {
        if (cancelled) return;
        setLoadError(
          `${t('The audio of this part could not be loaded.')} ${e instanceof Error ? e.message : ''}`.trim()
        );
      }
    }, LOAD_FALLBACK_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [audioUri, status.isLoaded, currentIdx, cacheKey, loadKey]);

  const retryLoad = useCallback(() => {
    setLoadError(null);
    setCachedUris((m) => {
      const next = { ...m };
      delete next[cacheKey];
      return next;
    });
    try {
      const f = new File(new Directory(Paths.cache, 'parts'), `${cacheKey}.mp3`);
      if (f.exists) f.delete();
    } catch {}
    setAutoPlayNext(true);
    setLoadKey((k) => k + 1);
  }, [cacheKey]);

  // Show title and controls on the lock screen
  useEffect(() => {
    if (!audioUri) return;
    try {
      player.setActiveForLockScreen(
        true,
        { title: current?.title || 'HeyVera', artist: 'HeyVera' },
        { showSeekBackward: true, showSeekForward: true }
      );
    } catch {}
  }, [player, audioUri, current?.title]);

  useEffect(() => {
    try {
      player.setPlaybackRate(SPEEDS[speedIdx]);
    } catch {}
  }, [player, speedIdx, audioUri]);

  // Resume once: jump to the saved part/position.
  useEffect(() => {
    if (resumedRef.current || !q.data) return;
    resumedRef.current = true;
    const p = q.data.progress;
    if (p && p.segment_idx < q.data.segments.length) {
      setSegmentIdx(p.segment_idx);
      if (p.position_seconds > 1) pendingSeekRef.current = p.position_seconds;
    }
  }, [q.data]);

  useEffect(() => {
    if (!status.isLoaded || !audioUri) return;
    if (pendingSeekRef.current != null) {
      const to = pendingSeekRef.current;
      pendingSeekRef.current = null;
      player.seekTo(to).catch(() => {});
    }
    if (autoPlayNext) {
      setAutoPlayNext(false);
      try {
        player.play();
      } catch {}
    }
  }, [status.isLoaded, audioUri, player, autoPlayNext]);

  // ---- On-demand preparation (same logic as the website) ----
  const requestedRef = useRef<Set<number>>(new Set());
  const [segErrors, setSegErrors] = useState<Record<number, string>>({});
  const [inFlight, setInFlight] = useState<Record<number, number>>({});
  const [lastEnd, setLastEnd] = useState<Record<number, number>>({});
  const [limitMsg, setLimitMsg] = useState<string | null>(null);
  // Set when the listener asked for the text: prepare every part, not only the next one.
  const [prepareAll, setPrepareAll] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const requestGenerate = useCallback(
    (idx: number, force = false) => {
      if (!narrationId || requestedRef.current.has(idx)) return;
      requestedRef.current.add(idx);
      setInFlight((f) => ({ ...f, [idx]: Date.now() }));
      setSegErrors((e) => {
        const next = { ...e };
        delete next[idx];
        return next;
      });
      api<{ result: string; error: string | null }>(`/api/narrations/${narrationId}/generate`, {
        method: 'POST',
        body: JSON.stringify({ idx, force }),
      })
        .then((r) => {
          if (r.result === 'limit') {
            setLimitMsg(t('Your listening time for this period is used up. Parts that are already made still play.'));
            queryClient.invalidateQueries({ queryKey: ['usage'] });
            return;
          }
          setSegErrors((e) => {
            const next = { ...e };
            if (r.error) next[idx] = tServer(r.error);
            else delete next[idx];
            return next;
          });
        })
        .catch((err: Error) => {
          // The phone gives up waiting after about a minute, or a gateway times out,
          // while the server keeps working and saves the part → keep polling.
          if (isNoConnection(err) || /connection|network|timed out|\((502|504|520|522|524)\)/i.test(err.message)) return;
          setSegErrors((e) => ({ ...e, [idx]: err.message }));
        })
        .finally(async () => {
          // First the new list, then free to ask again. The other way round, the old list still
          // said "pending": the same part was asked for again and again, and every answer
          // restarted the refresh, so new parts showed up late.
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
    [narrationId, refetch, queryClient]
  );

  useEffect(() => {
    if (limitMsg || offline) return;
    // The part that plays and the next one; then, in order, one more. Not further: new audio
    // counts towards the listening time, also when it is never heard.
    for (const i of [segmentIdx, segmentIdx + 1]) {
      if (segments[i]?.status === 'pending') requestGenerate(i);
    }
    const nextReady = [segmentIdx, segmentIdx + 1].every((i) => segments[i]?.status === 'ready');
    if (nextReady && segments[segmentIdx + 2]?.status === 'pending') requestGenerate(segmentIdx + 2);
    if (!prepareAll) return;
    for (const s of segments) {
      if (requestedRef.current.size >= PREPARE_AT_ONCE) break;
      if (s.status === 'pending') requestGenerate(s.idx);
    }
  }, [segments, segmentIdx, requestGenerate, lastEnd, limitMsg, offline, prepareAll]);

  // Auto-advance to the next part when the current one ends. Once per ending: "finished"
  // can still be set when the next part is shown, and used to run on to the last part.
  const finishHandled = useRef(false);
  useEffect(() => {
    if (!status.didJustFinish) {
      finishHandled.current = false;
      return;
    }
    if (finishHandled.current) return;
    finishHandled.current = true;
    if (segmentIdx < segments.length - 1) {
      setAutoPlayNext(true);
      setSegmentIdx(segmentIdx + 1);
    }
  }, [status.didJustFinish, segmentIdx, segments.length]);

  // A real listen (a minute or more) counts towards asking for a rating
  const listenedMinute = (status.currentTime || 0) >= 60 || segmentIdx > 0;
  useEffect(() => {
    if (narrationId && status.playing && listenedMinute) void noteListened(narrationId);
  }, [narrationId, status.playing, listenedMinute]);

  // Save progress every 5 s
  const posRef = useRef(0);
  posRef.current = status.currentTime || 0;
  useEffect(() => {
    if (!narrationId || !audioUri || offline) return;
    const save = () => {
      api('/api/playback', {
        method: 'POST',
        body: JSON.stringify({ narrationId, segmentIdx, positionSeconds: Math.floor(posRef.current) }),
      }).catch(() => {});
    };
    const timer = setInterval(save, 5000);
    return () => {
      clearInterval(timer);
      save();
    };
  }, [narrationId, segmentIdx, audioUri, offline]);

  const togglePlay = useCallback(() => {
    if (!audioUri) return;
    // Not loaded yet: start as soon as it is (a tap used to be lost silently).
    if (!status.isLoaded) {
      setAutoPlayNext(true);
      return;
    }
    try {
      if (player.playing) player.pause();
      else player.play();
    } catch {}
  }, [player, audioUri, status.isLoaded]);

  const seekBy = useCallback(
    (s: number) => {
      const dur = status.duration || 0;
      const to = Math.max(0, Math.min(dur > 1 ? dur - 0.5 : 0, (status.currentTime || 0) + s));
      player.seekTo(to).catch(() => {});
    },
    [player, status.currentTime, status.duration]
  );

  const [drag, setDrag] = useState<number | null>(null);
  const seekTo = useCallback(
    (at: number) => {
      const dur = status.duration || 0;
      // Not the very end: that would go straight on to the next part.
      player
        .seekTo(Math.max(0, Math.min(dur > 1 ? dur - 0.5 : 0, at * dur)))
        .catch(() => {})
        // The bar stays under the finger's last place until the player reports the new one.
        .finally(() => setTimeout(() => setDrag(null), 300));
    },
    [player, status.duration]
  );
  useEffect(() => setDrag(null), [segmentIdx]);

  const goTo = useCallback(
    (idx: number) => {
      setAutoPlayNext(status.playing);
      setSegmentIdx(idx);
    },
    [status.playing]
  );

  const [dlError, setDlError] = useState<string | null>(null);
  const startDownload = useCallback(async () => {
    if (!q.data || !narrationId) return;
    setDlError(null);
    const n = q.data.narration;
    try {
      await downloadListen(
        {
          narrationId,
          documentId: n.documentId ?? null,
          documentTitle: n.document_title || t('Document'),
          label: listenLabel(n.mode, n.style),
          totalParts: q.data.segments.length,
        },
        q.data.segments
      );
    } catch {
      useDownloads.getState().setProgress(narrationId, null);
      setDlError(t('The download stopped. Check your connection and try again.'));
    }
  }, [q.data, narrationId]);

  // ---- The text as a Word file: one file, when every part is ready ----
  const usage = useUsage().data;
  const [textBusy, setTextBusy] = useState(false);
  const onText = async () => {
    if (!narrationId || !usage || textBusy) return;
    if (!usage.textDownload) {
      router.push('/plans' as never);
      return;
    }
    const ready = segments.filter((s) => s.status === 'ready');
    if (ready.length < segments.length) {
      if (limitMsg) {
        Alert.alert(t('Listening time used up'), limitMsg);
        return;
      }
      if (prepareAll) {
        const failed = segments.some((s) => s.status === 'error');
        Alert.alert(
          failed ? t('A part could not be prepared') : t('Still preparing'),
          failed
            ? t('Open the part marked with a red sign and tap Try again.')
            : t('{a} of {b} parts are ready. Keep this screen open.', { a: ready.length, b: segments.length })
        );
        return;
      }
      // Listening time the remaining parts will use, from the average of the ready ones.
      const rest =
        (ready.reduce((n, s) => n + (s.duration || 0), 0) / Math.max(1, ready.length)) *
        (segments.length - ready.length);
      Alert.alert(
        t('Prepare all parts?'),
        t('The text is one file with every part, and {a} of {b} are ready.', { a: ready.length, b: segments.length }) +
          (rest >= 60
            ? ` ${t('Preparing the rest uses about {time} of your listening time.', { time: fmtAllowance(rest) })}`
            : ''),
        [
          { text: t('Cancel'), style: 'cancel' },
          { text: t('Prepare all'), onPress: () => setPrepareAll(true) },
        ]
      );
      return;
    }
    setTextBusy(true);
    try {
      await Share.share({ url: await downloadText(narrationId) });
    } catch (e) {
      Alert.alert(t('The text could not be downloaded'), e instanceof Error ? e.message : t('Please try again.'));
    } finally {
      setTextBusy(false);
    }
  };

  const confirmRemove = () =>
    Alert.alert(t('Remove download?'), t('The saved audio is deleted from this phone. You can still stream it.'), [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Remove'), style: 'destructive', onPress: () => narrationId && void removeDownload(narrationId) },
    ]);

  if (!isReady || !isAuthenticated) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const currentInFlight = inFlight[segmentIdx];
  const endedAt = lastEnd[segmentIdx];
  const waitingOnServer =
    current?.status === 'generating' &&
    currentInFlight === undefined &&
    endedAt !== undefined &&
    now - endedAt < STUCK_AFTER_MS;
  const stuck = current?.status === 'generating' && currentInFlight === undefined && !waitingOnServer;
  const waitedSec = currentInFlight ? Math.floor((now - currentInFlight) / 1000) : 0;

  const readyCount = segments.filter((s) => s.status === 'ready').length;
  const totalDuration = segments.reduce((acc, s) => acc + (s.duration || 0), 0);
  const generating = !limitMsg && !offline && segments.some((s) => s.status === 'pending' || s.status === 'generating');
  const modeLabel = narration ? showLabel(listenLabel(narration.mode, narration.style)) : '';

  const textLabel = !usage?.textDownload
    ? t('Download text (Word) · Plus and Pro')
    : readyCount < segments.length && prepareAll && !limitMsg
      ? t('Preparing the text… ({a}/{b} parts)', { a: readyCount, b: segments.length })
      : t('Download text (Word)');

  const segIcon = (s: Segment) => {
    if (s.status === 'ready') return <CheckCircle2 size={16} color={c.success} />;
    if (s.status === 'error') return <AlertCircle size={16} color={c.danger} />;
    if (s.status === 'generating') return <Loader2 size={16} color={c.warning} />;
    return <Circle size={16} color={c.muted} />;
  };

  // Where the finger is on the bar (0–1); after letting go, until the audio is there.
  const length = status.duration || current?.duration || 0;
  const shownTime = drag !== null ? drag * length : status.currentTime || 0;
  const page = pageAt(
    current && listenPages?.parts.find((p) => p.idx === current.idx)?.pages,
    shownTime / (length || Infinity)
  );


  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header
        title={narration?.document_title ? niceTitle(narration.document_title) : modeLabel}
        subtitle={
          offline
            ? `${modeLabel} · ${t('saved on this phone')}`
            : generating
              ? `${modeLabel} · ${t('preparing parts…')} (${readyCount}/${segments.length})`
              : modeLabel
        }
        right={
          <TouchableOpacity
            onPress={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            accessibilityLabel={t('Speed {x}x', { x: SPEEDS[speedIdx] })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10 }}
          >
            <Gauge size={20} color={c.muted} />
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{SPEEDS[speedIdx]}x</Text>
          </TouchableOpacity>
        }
      />

      {offline && (
        <View style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 4 }}>
          <View
            accessibilityRole="text"
            accessibilityLabel={t('Offline mode · playing from this phone')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingVertical: 6,
              paddingHorizontal: 14,
              borderRadius: 999,
              borderWidth: 1.5,
              borderColor: c.accent,
              backgroundColor: c.accentSoft,
            }}
          >
            <Plane size={16} color={c.accentText} />
            <Text style={{ color: c.accentText, fontSize: 13, fontWeight: '700' }}>
              {t('Offline mode · playing from this phone')}
            </Text>
          </View>
        </View>
      )}
      {q.isError && !offline && (
        <Text style={{ color: c.danger, paddingHorizontal: 24 }}>{(q.error as Error).message}</Text>
      )}

      <View style={{ paddingHorizontal: 24, paddingTop: 8, alignItems: 'center' }}>
        <Text numberOfLines={3} style={{ color: c.text, fontSize: 22, fontWeight: '800', textAlign: 'center' }}>
          {current?.title || '…'}
        </Text>
        <Text style={{ color: c.muted, fontSize: 14, marginTop: 6 }}>
          {t('Part {a}/{b}', { a: segmentIdx + 1, b: segments.length || 1 })} · {fmtTime(shownTime)} /{' '}
          {fmtTime(status.duration || current?.duration)}
        </Text>
        <SeekBar
          value={length > 0 ? shownTime / length : 0}
          disabled={!audioUri || !status.isLoaded}
          label={t('{a} of {b}', { a: fmtTime(shownTime), b: fmtTime(length) })}
          onDrag={setDrag}
          onSeek={seekTo}
          onStep={seekBy}
        />

        {audioUri && !status.isLoaded && !loadError && (
          <Text style={{ color: c.muted, fontSize: 14, marginTop: 14, textAlign: 'center' }}>
            {autoPlayNext ? t('Loading audio… it starts by itself.') : t('Loading audio…')}
          </Text>
        )}
        {audioUri && loadError && (
          <View style={{ marginTop: 14, alignItems: 'center' }}>
            <Text style={{ color: c.danger, fontSize: 14, textAlign: 'center' }}>{loadError}</Text>
            <TouchableOpacity
              onPress={retryLoad}
              style={{ marginTop: 10, backgroundColor: c.warning, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 9 }}
            >
              <Text style={{ color: '#0B0F14', fontSize: 14, fontWeight: '800' }}>{t('Try again')}</Text>
            </TouchableOpacity>
          </View>
        )}
        {!audioUri && current && limitMsg && !offline && (
          <View style={{ marginTop: 14, backgroundColor: c.accentSoft, borderRadius: 12, padding: 12 }}>
            <Text style={{ color: c.text, fontSize: 14 }}>{limitMsg}</Text>
            <TouchableOpacity onPress={() => router.push('/plans' as never)} style={{ marginTop: 8 }}>
              <Text style={{ color: c.accentText, fontSize: 14, fontWeight: '700' }}>{t('Get more listening time')}</Text>
            </TouchableOpacity>
          </View>
        )}
        {!audioUri && current && offline && (
          <Text style={{ color: c.muted, fontSize: 14, marginTop: 14, textAlign: 'center' }}>
            {t('This part is not saved on this phone. Connect to the internet to listen to it.')}
          </Text>
        )}
        {!audioUri && current && !limitMsg && !offline && (
          <Text style={{ color: c.warning, fontSize: 14, marginTop: 14, textAlign: 'center' }}>
            {current.status === 'error'
              ? t('This part could not be prepared.')
              : waitingOnServer
                ? t('Still preparing this part in the background. Waiting…')
                : stuck
                  ? t('Preparing this part was interrupted.')
                  : `${t('Preparing this part…')} ${waitedSec > 0 ? `(${waitedSec} s)` : ''}`}
          </Text>
        )}
        {!audioUri && current && !limitMsg && !offline && (current.status === 'error' || stuck) && (
          <TouchableOpacity
            onPress={() => requestGenerate(current.idx, true)}
            style={{ marginTop: 10, backgroundColor: c.warning, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 9 }}
          >
            <Text style={{ color: '#0B0F14', fontSize: 14, fontWeight: '800' }}>{t('Try again')}</Text>
          </TouchableOpacity>
        )}
        {!audioUri && current?.status === 'error' && segErrors[segmentIdx] && (
          <Text style={{ color: c.danger, fontSize: 12, marginTop: 8, textAlign: 'center' }}>
            {segErrors[segmentIdx]}
          </Text>
        )}
      </View>

      {page?.image ? <PageView page={page} /> : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18,
          paddingVertical: page?.image ? 14 : 24,
        }}
      >
        <TouchableOpacity
          onPress={() => (segmentIdx > 0 ? goTo(segmentIdx - 1) : player.seekTo(0).catch(() => {}))}
          accessibilityLabel={t('Previous part')}
          style={{ padding: 12 }}
        >
          <SkipBack size={28} color={c.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => seekBy(-15)} accessibilityLabel={t('Back 15 seconds')} style={{ padding: 12 }}>
          <RotateCcw size={28} color={c.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={togglePlay}
          disabled={!audioUri}
          accessibilityLabel={status.playing ? t('Pause') : t('Play')}
          style={{
            width: 88,
            height: 88,
            borderRadius: 44,
            backgroundColor: audioUri ? c.accent : c.cardLight,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {status.playing ? (
            <Pause size={38} color={c.onAccent} />
          ) : (
            <Play size={38} color={audioUri ? c.onAccent : c.muted} style={{ marginLeft: 4 }} />
          )}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => seekBy(15)} accessibilityLabel={t('Forward 15 seconds')} style={{ padding: 12 }}>
          <RotateCw size={28} color={c.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => segmentIdx < segments.length - 1 && goTo(segmentIdx + 1)}
          disabled={segmentIdx >= segments.length - 1}
          accessibilityLabel={t('Next part')}
          style={{ padding: 12, opacity: segmentIdx >= segments.length - 1 ? 0.4 : 1 }}
        >
          <SkipForward size={28} color={c.text} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={segments}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24, gap: 8 }}
        ListHeaderComponent={
          <View>
            <View style={{ paddingBottom: 12, gap: 6 }}>
              {dlProgress !== undefined ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}>
                  <ActivityIndicator color={c.accent} />
                  <Text style={{ color: c.muted, fontSize: 14 }}>
                    {t('Saving for offline…')} {dlProgress}/{segments.filter((x) => x.status === 'ready').length}
                  </Text>
                </View>
              ) : saved && saved.parts.length >= readyCount && readyCount === segments.length ? (
                <TouchableOpacity
                  onPress={confirmRemove}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}
                >
                  <Smartphone size={18} color={c.success} />
                  <Text style={{ color: c.muted, fontSize: 14 }}>
                    {t('Saved on this phone')} · <Text style={{ color: c.accentText, fontWeight: '700' }}>{t('Remove')}</Text>
                  </Text>
                </TouchableOpacity>
              ) : !offline && readyCount > 0 ? (
                <TouchableOpacity
                  onPress={() => void startDownload()}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: 11,
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderColor: c.line,
                  }}
                >
                  <Download size={18} color={c.accentText} />
                  <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>
                    {saved
                      ? t('Update offline copy ({a}/{b} parts)', { a: readyCount, b: segments.length })
                      : readyCount < segments.length
                        ? t('Save ready parts for offline ({a}/{b})', { a: readyCount, b: segments.length })
                        : t('Save for offline listening')}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {!offline && usage && segments.length > 0 && (
                <TouchableOpacity
                  onPress={() => void onText()}
                  disabled={textBusy}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: 11,
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderColor: c.line,
                  }}
                >
                  {textBusy ? <ActivityIndicator color={c.accent} /> : <FileText size={18} color={c.accentText} />}
                  <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>{textLabel}</Text>
                </TouchableOpacity>
              )}
              {dlError && <Text style={{ color: c.danger, fontSize: 12, textAlign: 'center' }}>{dlError}</Text>}
            </View>
            <Text style={{ color: c.muted, fontSize: 14, fontWeight: '700', marginBottom: 8 }}>
              {t('Parts')}
              {totalDuration > 0 ? ` · ${t('about {time} in total', { time: fmtTime(totalDuration) })}` : ''} ·{' '}
              {t('tap a part to listen')}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const active = item.idx === segmentIdx;
          return (
            <TouchableOpacity
              onPress={() => goTo(item.idx)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: active ? c.accentSoft : c.card,
                borderRadius: 14,
                padding: 15,
                borderWidth: 1.5,
                borderColor: active ? c.accent : 'transparent',
              }}
            >
              {segIcon(item)}
              <Text
                numberOfLines={2}
                style={{ flex: 1, color: active ? c.text : c.muted, fontSize: 15, fontWeight: active ? '700' : '500' }}
              >
                {item.title}
              </Text>
              <Text style={{ color: c.muted, fontSize: 13 }}>{fmtTime(item.duration)}</Text>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}
