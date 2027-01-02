/**
 * "Try it first" — a short sample on the sign-in screen, before any account: the voice and
 * the pages it reads, as in the player. Audio and pages are part of the app, so it works
 * offline and uses no server time. A real HeyVera "Read" listen of our own sample document.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, Text, TouchableOpacity, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { Pause, Play, RotateCcw } from 'lucide-react-native';
import { countStep } from '@/utils/count';
import { useTheme } from '@/utils/theme';
import { t as translate, useT } from '@/i18n';

const SAMPLE = require('../../assets/audio/sample.mp3');
// The top of each page, and the second of the sample where the voice gets to it.
const PAGES = [
  { page: 1, from: 0, image: require('../../assets/images/sample/page-1.jpg') },
  { page: 2, from: 6.8, image: require('../../assets/images/sample/page-2.jpg') },
  { page: 3, from: 10.9, image: require('../../assets/images/sample/page-3.jpg') },
  { page: 4, from: 32.6, image: require('../../assets/images/sample/page-4.jpg') },
  { page: 5, from: 37.1, image: require('../../assets/images/sample/page-5.jpg') },
];

/** `stopKey`: change it to pause the sample (e.g. when a sign-in button is tapped). */
export function SampleCard({ stopKey = 0 }: { stopKey?: number }) {
  const { t } = useT();
  const { c } = useTheme();
  const player = useAudioPlayer(SAMPLE, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    if (!status.didJustFinish) return;
    setEnded(true);
    AccessibilityInfo.announceForAccessibility(
      `${translate('Now try it with your own document.')} ${translate('Free for 7 days.')}`
    );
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
    countStep('sample');
  };

  const started = status.playing || (status.currentTime || 0) > 0;
  const pct = ended ? 100 : Math.min(100, ((status.currentTime || 0) / (status.duration || 1)) * 100);
  const time = ended ? 0 : status.currentTime || 0;
  const shown = PAGES.reduce((best, p) => (time >= p.from ? p : best), PAGES[0]);
  const label = status.playing ? t('Pause') : ended ? t('Play again') : started ? t('Continue') : t('Play sample');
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
          {ended ? t('Now try it with your own document.') : t('Try it first')}
        </Text>
        <Text style={{ color: ended ? c.accentText : c.muted, fontSize: 15, fontWeight: ended ? '700' : '400' }}>
          {ended ? t('Free for 7 days.') : t('A 40-second sample. No account needed.')}
        </Text>
      </View>

      <View style={{ borderRadius: 12, overflow: 'hidden', backgroundColor: '#FFFFFF', aspectRatio: 1100 / 560 }}>
        {/* All stay loaded, so a page change never flashes white. */}
        {PAGES.map((p) => (
          <Image
            key={p.page}
            source={p.image}
            resizeMode="cover"
            accessible={p === shown}
            accessibilityLabel={`The PDF You Keep Avoiding, ${t('Page {n}', { n: p.page })}`}
            style={{ position: 'absolute', width: '100%', height: '100%', opacity: p === shown ? 1 : 0 }}
          />
        ))}
        <View
          style={{
            position: 'absolute',
            right: 8,
            bottom: 8,
            backgroundColor: 'rgba(13,19,34,0.82)',
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 4,
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>{t('Page {n}', { n: shown.page })}</Text>
        </View>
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
