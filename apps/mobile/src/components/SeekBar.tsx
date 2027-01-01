/**
 * The player's progress bar: drag it, or tap anywhere on it, to move in the part.
 * `onDrag` gives the position (0–1) while the finger is down (null: the drag was broken off);
 * `onSeek` is called once, when it is lifted.
 */
import { useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';
import { useTheme } from '@/utils/theme';
import { useT } from '@/i18n';

export function SeekBar({
  value,
  disabled,
  label,
  onDrag,
  onSeek,
  onStep,
}: {
  value: number; // 0–1
  disabled: boolean;
  label: string; // for VoiceOver, e.g. "0:22 of 1:12"
  onDrag: (at: number | null) => void;
  onSeek: (at: number) => void;
  onStep: (seconds: number) => void;
}) {
  const { t } = useT();
  const { c } = useTheme();
  const [dragging, setDragging] = useState(false);
  const width = useRef(1);
  const start = useRef(0);
  const at = useRef(0);
  // The responder is made once; it reads the newest props from here.
  const props = useRef({ disabled, onDrag, onSeek });
  props.current = { disabled, onDrag, onSeek };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !props.current.disabled,
      onMoveShouldSetPanResponder: () => !props.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        start.current = e.nativeEvent.locationX;
        at.current = Math.min(1, Math.max(0, start.current / width.current));
        setDragging(true);
        props.current.onDrag(at.current);
      },
      onPanResponderMove: (_e, g) => {
        at.current = Math.min(1, Math.max(0, (start.current + g.dx) / width.current));
        props.current.onDrag(at.current);
      },
      onPanResponderRelease: () => {
        setDragging(false);
        props.current.onSeek(at.current);
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        props.current.onDrag(null);
      },
    })
  ).current;

  const pct = Math.min(100, Math.max(0, value * 100));
  const thumb = dragging ? 22 : 14;
  return (
    <View
      {...pan.panHandlers}
      onLayout={(e) => {
        width.current = Math.max(1, e.nativeEvent.layout.width);
      }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('Position in this part')}
      accessibilityValue={{ text: label }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 15 : -15)}
      // Taller than the bar, so a finger finds it.
      style={{ width: '100%', height: 36, justifyContent: 'center', marginTop: 4 }}
    >
      {/* The children take no touches: positions are always measured from the whole bar. */}
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: c.cardLight, overflow: 'hidden' }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.accent, width: `${pct}%` }} />
      </View>
      {!disabled && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: `${pct}%`,
            marginLeft: -thumb / 2,
            width: thumb,
            height: thumb,
            borderRadius: thumb / 2,
            backgroundColor: c.accent,
          }}
        />
      )}
    </View>
  );
}
