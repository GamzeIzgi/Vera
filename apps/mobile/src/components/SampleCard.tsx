/**
 * "Hear it first" — a short sample on the sign-in screen, before any account.
 * The audio is part of the app (assets/audio/sample.mp3), so it plays offline and
 * uses no server time. It is a real HeyVera "Read" listen of our own sample document.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Text, TouchableOpacity, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { FileText, Pause, Play, RotateCcw } from 'lucide-react-native';
import { useTheme } from '@/utils/theme';

const SAMPLE = require('../../assets/audio/sample.mp3');

/** `stopKey`: change it to pause the sample (e.g. when a sign-in button is tapped). */
export function SampleCard({ stopKey = 0 }: { stopKey?: number }) {
  const { c } = useTheme();
  const player = useAudioPlayer(SAMPLE, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    if (!status.didJustFinish) return;
    setEnded(true);
    AccessibilityInfo.announceForAccessibility('Now try it with your own document. Free for 7 days.');
  }, [status.didJustFinish]);

  useEffect(() => {
    if (stopKey > 0) player.pause();
  }, [stopKey, player]);

  const toggle = async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    // Heard with the silent switch on too, like the player; stops when the app is left.
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: 'doNotMix',
    }).catch(() => {});
    if (ended) {
      setEnded(false);
      await player.seekTo(0).catch(() => {});
    }
    player.play();
  };

  const started = status.playing || (status.currentTime || 0) > 0;
  const pct = ended ? 100 : Math.min(100, ((status.currentTime || 0) / (status.duration || 1)) * 100);
  const label = status.playing ? 'Pause' : ended ? 'Play again' : started ? 'Continue' : 'Play sample';
  const Icon = status.playing ? Pause : ended ? RotateCcw : Play;

  return (
    <View
      style={{
        backgroundColor: c.card,
        borderRadius: 18,
        borderWidth: 1.5,
        borderColor: c.accent,
        padding: 16,
        gap: 12,
      }}
    >
      <View style={{ gap: 3 }}>
        <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>
          {ended ? 'Now try it with your own document.' : 'Hear it first'}
        </Text>
        <Text style={{ color: ended ? c.accentText : c.muted, fontSize: 15, fontWeight: ended ? '700' : '400' }}>
          {ended ? 'Free for 7 days.' : 'A 30-second sample. No account needed.'}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <FileText size={16} color={c.muted} />
        <Text style={{ color: c.muted, fontSize: 13, flex: 1 }} numberOfLines={1}>
          Better Meetings Report · PDF
        </Text>
      </View>
      <View style={{ height: 5, borderRadius: 3, backgroundColor: c.line, overflow: 'hidden' }}>
        <View style={{ height: 5, width: `${pct}%`, backgroundColor: c.accent }} />
      </View>

      <TouchableOpacity
        onPress={() => void toggle()}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{
          backgroundColor: ended ? c.accentSoft : c.accent,
          borderRadius: 16,
          paddingVertical: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
        }}
      >
        <Icon size={19} color={ended ? c.accentText : c.onAccent} />
        <Text style={{ color: ended ? c.accentText : c.onAccent, fontSize: 17, fontWeight: '800' }}>{label}</Text>
      </TouchableOpacity>
    </View>
  );
}
