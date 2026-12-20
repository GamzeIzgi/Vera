/**
 * All listens, newest first, with a filter by document. Listens saved on the phone
 * are marked; without a connection only those are shown.
 */
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Play, Smartphone } from 'lucide-react-native';
import { useRequireAuth } from '@/utils/auth/useAuth';
import { useAuthStore } from '@/utils/auth/store';
import { useTheme } from '@/utils/theme';
import { niceTitle, useNarrations } from '@/utils/vera';
import { belongsTo, useDownloads } from '@/utils/downloads';
import { Chip, Header, Select } from '@/components/ui';
import { ListenRow } from '@/components/ListenRow';

export default function ListensScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ documentId?: string; saved?: string }>();
  const { isAuthenticated, isReady } = useRequireAuth();
  const userId = useAuthStore((s) => s.auth?.user?.id);
  const q = useNarrations();
  const loadDownloads = useDownloads((s) => s.load);
  const downloads = useDownloads((s) => s.items);
  useEffect(() => {
    void loadDownloads();
  }, [loadDownloads]);

  const [doc, setDoc] = useState<string>(params.documentId ?? 'all');
  const [onlySaved, setOnlySaved] = useState(params.saved === '1');

  const all = q.data ?? [];
  const docOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const n of all) if (!seen.has(n.document_id)) seen.set(n.document_id, niceTitle(n.document_title));
    return [{ value: 'all', label: 'All documents' }, ...[...seen].map(([value, label]) => ({ value, label }))];
  }, [all]);

  const list = all.filter((n) => (doc === 'all' || n.document_id === doc) && (!onlySaved || downloads[n.id]));
  const offlineList = Object.values(downloads)
    .filter((l) => belongsTo(l, userId))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  if (!isReady || !isAuthenticated) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header title="Your listens" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: insets.bottom + 40, gap: 10 }}>
        {q.isError && !q.data ? (
          <>
            <Text style={{ color: c.muted, fontSize: 14, marginBottom: 4 }}>
              You are offline. These listens are saved on this phone:
            </Text>
            {offlineList.length === 0 && (
              <Text style={{ color: c.muted, fontSize: 14 }}>Nothing saved yet. In the player, tap “Save for offline listening”.</Text>
            )}
            {offlineList.map((s) => (
              <TouchableOpacity
                key={s.narrationId}
                onPress={() => router.push({ pathname: '/player' as never, params: { narrationId: s.narrationId } })}
                style={{ backgroundColor: c.card, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <Smartphone size={18} color={c.success} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>{niceTitle(s.documentTitle)}</Text>
                  <Text style={{ color: c.muted, fontSize: 13 }}>{s.label} · {s.parts.length} parts</Text>
                </View>
                <Play size={20} color={c.accentText} />
              </TouchableOpacity>
            ))}
          </>
        ) : q.isLoading ? (
          <ActivityIndicator color={c.accent} style={{ paddingVertical: 40 }} />
        ) : (
          <>
            <Select title="Document" value={doc} options={docOptions} onChange={setDoc} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Chip label="All listens" selected={!onlySaved} onPress={() => setOnlySaved(false)} />
              <Chip label="Saved on phone" selected={onlySaved} onPress={() => setOnlySaved(true)} />
            </View>
            <Text style={{ color: c.muted, fontSize: 13 }}>
              {list.length} {list.length === 1 ? 'listen' : 'listens'}
            </Text>
            {list.map((n) => (
              <ListenRow key={n.id} n={n} showDocument={doc === 'all'} />
            ))}
            {list.length === 0 && (
              <Text style={{ color: c.muted, fontSize: 14, textAlign: 'center', paddingVertical: 30 }}>
                {onlySaved ? 'No listens saved on this phone yet.' : 'No listens yet.'}
              </Text>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
