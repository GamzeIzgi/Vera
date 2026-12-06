/**
 * Player — big controls, section list, speed, background audio, resume.
 */
import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { View, Text, FlatList, TouchableOpacity } from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Play,
  Pause,
  RotateCcw,
  SkipBack,
  SkipForward,
  ChevronLeft,
  Gauge,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { useRequireAuth } from '@/utils/auth/useAuth';
import { authFetch } from '@/utils/auth/getSession';

const colors = {
  bg: '#0B0F14',
  card: '#151C26',
  cardLight: '#1E2836',
  text: '#F2F5F7',
  muted: '#8A94A6',
  accent: '#85CED1',
  accentSoft: '#1B3538',
  danger: '#FF5A6E',
  success: '#3ECF8E',
  warning: '#F5B759',
};

const SPEEDS = [0.8, 1.0, 1.2, 1.5, 2.0];

interface Segment {
  id: string;
  idx: number;
  title: string;
  audio_url: string | null;
  duration: number | null;
  status: 'pending' | 'generating' | 'ready' | 'error';
}

function fmt(sec: number | null | undefined): string {
  if (sec == null) return '–:––';
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function PlayerScreen() {
  const { narrationId } = useLocalSearchParams<{ narrationId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isReady } = useRequireAuth();

  const [segmentIdx, setSegmentIdx] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [resumed, setResumed] = useState(false);

  // Poll narration while generating
  const narrationQuery = useQuery({
    queryKey: ['narration', narrationId],
    queryFn: async () => {
      const res = await authFetch(`/api/narrations/${narrationId}`);
      if (!res.ok) throw new Error('Could not load the narration');
      return res.json();
    },
    enabled: !!narrationId && !!isAuthenticated,
    refetchInterval: (query) => {
      const d = query.state.data;
      if (!d) return 3000;
      const segs: Segment[] = d.segments || [];
      const stillGenerating =
        d.narration?.status === 'generating' ||
        segs.some((s) => s.status === 'pending' || s.status === 'generating');
      return stillGenerating ? 5000 : false;
    },
  });

  const narration = narrationQuery.data?.narration;
  const segments: Segment[] = useMemo(
    () => narrationQuery.data?.segments || [],
    [narrationQuery.data]
  );
  const savedProgress = narrationQuery.data?.progress;

  const currentSegment = segments[segmentIdx];
  const audioUri = currentSegment?.audio_url || null;

  // Background / lock-screen audio mode
  useEffect(() => {
    Promise.resolve(
      setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'duckOthers',
      })
    ).catch(() => {});
  }, []);

  const player = useAudioPlayer(audioUri ? { uri: audioUri } : null);
  const status = useAudioPlayerStatus(player);

  // Apply speed
  useEffect(() => {
    try {
      player.setPlaybackRate(SPEEDS[speedIdx]);
    } catch {}
  }, [player, speedIdx, audioUri]);

  // On-demand generation: when the current or next segment is pending, ask the
  // backend to generate it (never twice at the same time for the same idx).
  const generatingRef = useRef<Set<number>>(new Set());
  // Bumped after every generate call, so a segment that is still "pending" after a
  // step (LLM script written, TTS next) is requested again.
  const [generateTick, setGenerateTick] = useState(0);
  const segmentsRef = useRef<Segment[]>([]);
  segmentsRef.current = segments;
  // Set when the listening allowance is used up: stop asking for new parts.
  const [limitReached, setLimitReached] = useState(false);

  const triggerGenerate = useCallback(
    (idx: number) => {
      if (!narrationId || limitReached || generatingRef.current.has(idx)) return;
      generatingRef.current.add(idx);
      authFetch(`/api/narrations/${narrationId}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idx }),
      })
        .then(async (res) => {
          const data = await res.json().catch(() => null);
          if (data?.result === 'limit') setLimitReached(true);
        })
        .catch((e) => console.error('Generate error', e))
        .finally(() => {
          generatingRef.current.delete(idx);
          setGenerateTick((t) => t + 1);
          narrationQuery.refetch();
        });
    },
    [narrationId, narrationQuery, limitReached]
  );

  useEffect(() => {
    const candidates = [segmentIdx, segmentIdx + 1];
    for (const idx of candidates) {
      const seg = segmentsRef.current[idx];
      if (seg && seg.status === 'pending') {
        triggerGenerate(idx);
      }
    }
  }, [segmentIdx, segments, triggerGenerate, generateTick]);

  // Resume from saved position once first segment loads
  useEffect(() => {
    if (resumed || !savedProgress || !status.isLoaded || !audioUri) return;
    if (savedProgress.segment_idx && savedProgress.segment_idx !== segmentIdx) {
      setSegmentIdx(savedProgress.segment_idx);
      setResumed(true);
      return;
    }
    if ((savedProgress.position_seconds || 0) > 1) {
      try {
        player.seekTo(savedProgress.position_seconds);
      } catch {}
    }
    setResumed(true);
  }, [resumed, savedProgress, status.isLoaded, player, audioUri, segmentIdx]);

  // Auto-advance to next segment when current ends, and auto-play it once loaded
  const [autoPlayNext, setAutoPlayNext] = useState(false);
  useEffect(() => {
    const nearEnd =
      status.duration > 0 && status.currentTime >= status.duration - 0.1 && !status.playing;
    if (!status.didJustFinish && !nearEnd) return;
    if (segmentIdx < segments.length - 1) {
      setAutoPlayNext(true);
      setSegmentIdx((i) => i + 1);
    }
  }, [
    status.didJustFinish,
    status.currentTime,
    status.duration,
    status.playing,
    segmentIdx,
    segments.length,
  ]);

  // Start playing automatically when the next segment's audio is loaded
  useEffect(() => {
    if (autoPlayNext && status.isLoaded && audioUri) {
      setAutoPlayNext(false);
      try {
        player.play();
      } catch {}
    }
  }, [autoPlayNext, status.isLoaded, player, audioUri]);

  // Save progress every 5s while playing
  useEffect(() => {
    if (!narrationId) return;
    const save = () => {
      authFetch('/api/playback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          narrationId,
          segmentIdx,
          positionSeconds: Math.floor(player.currentTime || 0),
        }),
      }).catch(() => {});
    };
    const interval = setInterval(save, 5000);
    return () => {
      clearInterval(interval);
      save();
    };
  }, [narrationId, segmentIdx, player.currentTime]);

  const togglePlay = useCallback(() => {
    if (player.playing) {
      player.pause();
    } else {
      player.play();
    }
  }, [player]);

  const back15 = useCallback(() => {
    player.seekTo(Math.max(0, (status.currentTime || 0) - 15)).catch(() => {});
  }, [player, status.currentTime]);

  const prevSection = useCallback(() => {
    if (segmentIdx > 0) {
      setSegmentIdx(segmentIdx - 1);
    } else {
      player.seekTo(0).catch(() => {});
    }
  }, [segmentIdx, player]);

  const nextSection = useCallback(() => {
    if (segmentIdx < segments.length - 1) {
      setSegmentIdx(segmentIdx + 1);
    }
  }, [segmentIdx, segments.length]);

  if (!isReady || !isAuthenticated) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  const isPlaying = status.playing;
  const totalDuration = segments.reduce((acc, s) => acc + (s.duration || 0), 0);
  const readyCount = segments.filter((s) => s.status === 'ready').length;
  const generating =
    !limitReached &&
    (narration?.status === 'generating' ||
      segments.some((s) => s.status === 'pending' || s.status === 'generating'));

  const segStatusIcon = (s: Segment) => {
    if (s.status === 'ready') return <CheckCircle2 size={16} color={colors.success} />;
    if (s.status === 'error') return <AlertCircle size={16} color={colors.danger} />;
    return <Loader2 size={16} color={colors.warning} />;
  };

  const modeLabel =
    narration?.mode === 'read'
      ? 'Read · Word for word'
      : narration?.mode === 'explain'
        ? `Explain · ${narration?.style === 'podcast' ? 'Podcast' : 'Single narrator'}`
        : 'Abstract · Summary';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12,
          paddingVertical: 10,
        }}
      >
        <TouchableOpacity onPress={() => router.back()} style={{ padding: 10 }}>
          <ChevronLeft size={28} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 4 }}>
          <Text style={{ color: colors.muted, fontSize: 12 }}>{modeLabel}</Text>
          {generating && (
            <Text style={{ color: colors.warning, fontSize: 12 }}>
              Preparing parts in the background… ({readyCount}/{segments.length})
            </Text>
          )}
          {limitReached && (
            <Text style={{ color: colors.warning, fontSize: 12 }}>
              Your listening time for this period is used up. Parts already made still play.
            </Text>
          )}
        </View>
        <TouchableOpacity
          onPress={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10 }}
        >
          <Gauge size={20} color={colors.muted} />
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>
            {SPEEDS[speedIdx]}x
          </Text>
        </TouchableOpacity>
      </View>

      {/* Now playing */}
      <View style={{ paddingHorizontal: 24, paddingTop: 12, alignItems: 'center' }}>
        <Text
          numberOfLines={2}
          style={{ color: colors.text, fontSize: 22, fontWeight: '800', textAlign: 'center' }}
        >
          {currentSegment?.title || '…'}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 14, marginTop: 6 }}>
          Part {segmentIdx + 1}/{segments.length || 1} · {fmt(status.currentTime)} /{' '}
          {fmt(status.duration || currentSegment?.duration)}
        </Text>
        {/* Progress bar */}
        <View
          style={{
            width: '100%',
            height: 6,
            backgroundColor: colors.cardLight,
            borderRadius: 3,
            marginTop: 16,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              height: 6,
              borderRadius: 3,
              backgroundColor: colors.accent,
              width: `${Math.min(100, ((status.currentTime || 0) / (status.duration || 1)) * 100)}%`,
            }}
          />
        </View>
      </View>

      {/* Controls */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 24,
          paddingVertical: 28,
        }}
      >
        <TouchableOpacity
          onPress={prevSection}
          disabled={segmentIdx === 0}
          style={{ padding: 12, opacity: segmentIdx === 0 ? 0.4 : 1 }}
        >
          <SkipBack size={30} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={back15} style={{ padding: 12 }}>
          <RotateCcw size={28} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={togglePlay}
          disabled={!audioUri}
          style={{
            width: 92,
            height: 92,
            borderRadius: 46,
            backgroundColor: audioUri ? colors.accent : colors.cardLight,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isPlaying ? (
            <Pause size={40} color="#0B0F14" />
          ) : (
            <Play size={40} color="#0B0F14" style={{ marginLeft: 4 }} />
          )}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            player.seekTo(Math.max(0, (status.currentTime || 0) + 15)).catch(() => {});
          }}
          style={{ padding: 12, transform: [{ scaleX: -1 }] }}
        >
          <RotateCcw size={28} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={nextSection}
          disabled={segmentIdx >= segments.length - 1}
          style={{ padding: 12, opacity: segmentIdx >= segments.length - 1 ? 0.4 : 1 }}
        >
          <SkipForward size={30} color={colors.text} />
        </TouchableOpacity>
      </View>

      {/* Section list */}
      <FlatList
        data={segments}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 24, gap: 8 }}
        ListHeaderComponent={
          <Text
            style={{
              color: colors.muted,
              fontSize: 13,
              fontWeight: '700',
              textTransform: 'uppercase',
              marginBottom: 8,
              marginTop: 8,
            }}
          >
            Parts · about {fmt(totalDuration)} in total
          </Text>
        }
        renderItem={({ item }) => {
          const active = item.idx === segmentIdx;
          return (
            <TouchableOpacity
              onPress={() => {
                if (item.status === 'ready') {
                  setSegmentIdx(item.idx);
                } else if (item.status === 'error') {
                  // retry a failed segment
                  triggerGenerate(item.idx);
                }
              }}
              disabled={item.status !== 'ready' && item.status !== 'error'}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: active ? colors.accentSoft : colors.card,
                borderRadius: 14,
                padding: 16,
                borderWidth: 1.5,
                borderColor: active ? colors.accent : 'transparent',
                opacity: item.status === 'ready' ? 1 : 0.6,
              }}
            >
              {segStatusIcon(item)}
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: active ? colors.text : colors.muted,
                    fontSize: 15,
                    fontWeight: active ? '700' : '500',
                  }}
                >
                  {item.title}
                </Text>
              </View>
              <Text style={{ color: colors.muted, fontSize: 13 }}>{fmt(item.duration)}</Text>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}
