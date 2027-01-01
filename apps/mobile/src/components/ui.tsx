/**
 * Small shared UI pieces for the HeyVera screens, all theme-aware.
 */
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronDown, ChevronLeft } from 'lucide-react-native';
import { useTheme } from '@/utils/theme';
import { usageLine, useUsage } from '@/utils/vera';
import { useT } from '@/i18n';

export function Header({ title, subtitle, right }: { title?: string; subtitle?: string; right?: React.ReactNode }) {
  const { t } = useT();
  const { c } = useTheme();
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 }}>
      <TouchableOpacity
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        accessibilityLabel={t('Back')}
        style={{ padding: 10 }}
      >
        <ChevronLeft size={28} color={c.text} />
      </TouchableOpacity>
      <View style={{ flex: 1, marginLeft: 2 }}>
        {!!title && (
          <Text numberOfLines={1} style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>
            {title}
          </Text>
        )}
        {!!subtitle && <Text style={{ color: c.muted, fontSize: 12 }}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

export function SectionTitle({ children, note }: { children: React.ReactNode; note?: string }) {
  const { c } = useTheme();
  return (
    <Text style={{ color: c.muted, fontSize: 14, fontWeight: '700', marginBottom: 8 }}>
      {children}
      {note ? <Text style={{ fontWeight: '400' }}> {note}</Text> : null}
    </Text>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 8,
        borderRadius: 14,
        backgroundColor: selected ? c.accentSoft : c.card,
        borderWidth: 1.5,
        borderColor: selected ? c.accent : c.line,
      }}
    >
      {selected && <Check size={15} color={c.accentText} />}
      <Text
        style={{
          flexShrink: 1, // long words in some languages
          color: selected ? c.text : c.muted,
          fontSize: 14,
          fontWeight: '600',
          textAlign: 'center',
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

/** A field that opens a list to pick one option (like a dropdown on the website). */
export function Select({
  value,
  options,
  onChange,
  title,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  title: string;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? '';
  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${current}`}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderRadius: 14,
          borderWidth: 1.5,
          borderColor: c.line,
          backgroundColor: c.card,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      >
        <Text style={{ flex: 1, color: c.text, fontSize: 16 }}>{current}</Text>
        <ChevronDown size={20} color={c.muted} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' }}
        >
          <Pressable
            style={{
              backgroundColor: c.bg,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              paddingBottom: insets.bottom + 12,
              maxHeight: '75%',
            }}
          >
            <Text style={{ color: c.text, fontSize: 17, fontWeight: '800', padding: 20, paddingBottom: 8 }}>
              {title}
            </Text>
            <FlatList
              data={options}
              keyExtractor={(o) => o.value}
              renderItem={({ item }) => {
                const on = item.value === value;
                return (
                  <TouchableOpacity
                    onPress={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 20,
                      paddingVertical: 15,
                      backgroundColor: on ? c.accentSoft : 'transparent',
                    }}
                  >
                    <Text style={{ flex: 1, color: c.text, fontSize: 16, fontWeight: on ? '700' : '400' }}>
                      {item.label}
                    </Text>
                    {on && <Check size={18} color={c.accentText} />}
                  </TouchableOpacity>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  busy,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || busy}
      style={[
        {
          backgroundColor: c.accent,
          borderRadius: 18,
          paddingVertical: 17,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          opacity: disabled || busy ? 0.55 : 1,
        },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={c.onAccent} /> : icon}
      <Text style={{ color: c.onAccent, fontSize: 17, fontWeight: '800' }}>{label}</Text>
    </TouchableOpacity>
  );
}

export function ErrorBox({ message }: { message: string | null }) {
  const { c } = useTheme();
  if (!message) return null;
  return (
    <View style={{ backgroundColor: c.dangerSoft, borderRadius: 12, padding: 12 }}>
      <Text style={{ color: c.danger, fontSize: 14 }}>{message}</Text>
    </View>
  );
}

/** "Trial week: 2 h 40 min of new audio left…" with a progress bar. */
export function UsageNote({ showPlans = true }: { showPlans?: boolean }) {
  const { t } = useT();
  const { c } = useTheme();
  const router = useRouter();
  const { data } = useUsage();
  if (!data) return null;
  const line = usageLine(data);
  if (!line) return null;
  const empty = (data.remainingSeconds ?? 1) <= 0;
  const pct =
    data.limitSeconds && data.limitSeconds > 0 ? Math.min(100, (data.usedSeconds / data.limitSeconds) * 100) : 0;
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Text style={{ color: empty ? c.warning : c.muted, fontSize: 13, lineHeight: 18 }}>
        {line}
        {empty ? ` ${t('Listening again to what you already made stays free.')}` : ''}
      </Text>
      <View style={{ marginTop: 8, height: 6, borderRadius: 3, backgroundColor: c.cardLight, overflow: 'hidden' }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.accent, width: `${pct}%` }} />
      </View>
      {showPlans && (data.plan === 'trial' || data.plan === 'free' || empty) && (
        <TouchableOpacity onPress={() => router.push('/plans' as never)} style={{ marginTop: 8 }}>
          <Text style={{ color: c.accentText, fontSize: 13, fontWeight: '700' }}>
            {empty ? t('Get more listening time') : t('See Plus and Pro')}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
