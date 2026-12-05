/**
 * Mod seçimi — Read / Explain / Abstract cards + options + "Hemen dinle".
 */
import { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Lightbulb, Zap, ChevronLeft, Check } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRequireAuth } from '@/utils/auth/useAuth';
import { authFetch } from '@/utils/auth/getSession';

const colors = {
  bg: '#0B0F14',
  card: '#151C26',
  cardLight: '#1E2836',
  text: '#F2F5F7',
  muted: '#8A94A6',
  accent: '#4F8CFF',
  accentSoft: '#22334D',
};

type Mode = 'read' | 'explain' | 'abstract';

const MODES: { key: Mode; title: string; subtitle: string; Icon: typeof BookOpen }[] = [
  { key: 'read', title: 'Read', subtitle: 'Aynen oku', Icon: BookOpen },
  { key: 'explain', title: 'Explain', subtitle: 'Anlat', Icon: Lightbulb },
  { key: 'abstract', title: 'Abstract', subtitle: 'Kısa özet', Icon: Zap },
];

function OptionChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        borderRadius: 14,
        backgroundColor: selected ? colors.accentSoft : colors.cardLight,
        borderWidth: 1.5,
        borderColor: selected ? colors.accent : 'transparent',
      }}
    >
      {selected && <Check size={16} color={colors.accent} />}
      <Text
        style={{ color: selected ? colors.text : colors.muted, fontSize: 14, fontWeight: '600' }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export default function ModeScreen() {
  const { documentId } = useLocalSearchParams<{ documentId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { isAuthenticated, isReady } = useRequireAuth();
  const [mode, setMode] = useState<Mode>('read');
  const [style, setStyle] = useState<'single' | 'podcast'>('single');
  const [length, setLength] = useState<'short' | 'normal' | 'full'>('normal');
  const [language, setLanguage] = useState<'tr' | 'en'>('tr');
  const [creating, setCreating] = useState(false);

  const docQuery = useQuery({
    queryKey: ['document', documentId],
    queryFn: async () => {
      const res = await authFetch(`/api/documents/${documentId}`);
      if (!res.ok) throw new Error('Belge yüklenemedi');
      return res.json();
    },
    enabled: !!documentId && !!isAuthenticated,
  });

  const startListening = async () => {
    if (creating) return;
    setCreating(true);
    try {
      const res = await authFetch('/api/narrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId,
          mode,
          style: mode === 'explain' ? style : null,
          length: mode === 'explain' ? length : null,
          language,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        Alert.alert('Hata', err.error || 'Anlatım başlatılamadı');
        return;
      }
      const data = await res.json();
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      router.replace({ pathname: '/player' as never, params: { narrationId: data.id } });
    } catch (e) {
      console.error(e);
      Alert.alert('Hata', 'Bir sorun oluştu');
    } finally {
      setCreating(false);
    }
  };

  if (!isReady || !isAuthenticated) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  const doc = docQuery.data?.document;
  const sections = docQuery.data?.sections || [];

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
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>
            {doc?.title || '…'}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 12 }}>
            {doc
              ? `${doc.file_type.toUpperCase()} · ${doc.page_count} sayfa · ${sections.length} bölüm`
              : ''}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 140, gap: 20 }}
      >
        {/* Mode cards */}
        {MODES.map(({ key, title, subtitle, Icon }) => {
          const selected = mode === key;
          return (
            <TouchableOpacity
              key={key}
              onPress={() => setMode(key)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 16,
                backgroundColor: selected ? colors.accentSoft : colors.card,
                borderRadius: 20,
                padding: 20,
                borderWidth: 2,
                borderColor: selected ? colors.accent : 'transparent',
              }}
            >
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  backgroundColor: colors.cardLight,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={28} color={selected ? colors.accent : colors.muted} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{title}</Text>
                <Text style={{ color: colors.muted, fontSize: 14, marginTop: 2 }}>{subtitle}</Text>
              </View>
              {selected && <Check size={24} color={colors.accent} />}
            </TouchableOpacity>
          );
        })}

        {/* Explain options */}
        {mode === 'explain' && (
          <View style={{ gap: 12 }}>
            <Text
              style={{
                color: colors.muted,
                fontSize: 13,
                fontWeight: '700',
                textTransform: 'uppercase',
              }}
            >
              Anlatım biçimi
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <OptionChip
                label="Tek anlatıcı"
                selected={style === 'single'}
                onPress={() => setStyle('single')}
              />
              <OptionChip
                label="Podcast (iki sunucu)"
                selected={style === 'podcast'}
                onPress={() => setStyle('podcast')}
              />
            </View>
            <Text
              style={{
                color: colors.muted,
                fontSize: 13,
                fontWeight: '700',
                textTransform: 'uppercase',
              }}
            >
              Uzunluk
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <OptionChip
                label="Kısa"
                selected={length === 'short'}
                onPress={() => setLength('short')}
              />
              <OptionChip
                label="Normal"
                selected={length === 'normal'}
                onPress={() => setLength('normal')}
              />
              <OptionChip
                label="Tam"
                selected={length === 'full'}
                onPress={() => setLength('full')}
              />
            </View>
          </View>
        )}

        {/* Language */}
        <View style={{ gap: 12 }}>
          <Text
            style={{
              color: colors.muted,
              fontSize: 13,
              fontWeight: '700',
              textTransform: 'uppercase',
            }}
          >
            Ses dili
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <OptionChip
              label="Türkçe"
              selected={language === 'tr'}
              onPress={() => setLanguage('tr')}
            />
            <OptionChip
              label="English"
              selected={language === 'en'}
              onPress={() => setLanguage('en')}
            />
          </View>
        </View>
      </ScrollView>

      {/* CTA */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 16,
          paddingTop: 12,
          backgroundColor: colors.bg,
        }}
      >
        <TouchableOpacity
          onPress={startListening}
          disabled={creating || docQuery.isLoading}
          style={{
            backgroundColor: colors.accent,
            borderRadius: 18,
            paddingVertical: 18,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 10,
            opacity: creating ? 0.6 : 1,
          }}
        >
          {creating && <ActivityIndicator color="#fff" />}
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>Hemen dinle</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
