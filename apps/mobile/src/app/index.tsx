/**
 * Kütüphane — list of user's documents + upload button.
 */
import { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import {
  FileText,
  Presentation,
  Plus,
  AlertCircle,
  Clock,
  CheckCircle2,
  Play,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRequireAuth } from '@/utils/auth/useAuth';
import { authFetch } from '@/utils/auth/getSession';
import useUpload from '@/utils/useUpload';

const colors = {
  bg: '#0B0F14',
  card: '#151C26',
  cardLight: '#1E2836',
  text: '#F2F5F7',
  muted: '#8A94A6',
  accent: '#4F8CFF',
  danger: '#FF5A6E',
  success: '#3ECF8E',
  warning: '#F5B759',
};

const MAX_SIZE = 50 * 1024 * 1024; // 50 MB

interface Doc {
  id: string;
  title: string;
  file_type: 'pdf' | 'pptx';
  page_count: number;
  status: 'processing' | 'ready' | 'error';
  error_message: string | null;
  section_count: number;
}

function StatusBadge({ status }: { status: Doc['status'] }) {
  const map = {
    processing: { label: 'İşleniyor', color: colors.warning, Icon: Clock },
    ready: { label: 'Hazır', color: colors.success, Icon: CheckCircle2 },
    error: { label: 'Hata', color: colors.danger, Icon: AlertCircle },
  } as const;
  const { label, color, Icon } = map[status];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon size={13} color={color} />
      <Text style={{ color, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export default function LibraryScreen() {
  const { isAuthenticated, isReady, signIn } = useRequireAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [upload] = useUpload();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const docsQuery = useQuery({
    queryKey: ['documents'],
    queryFn: async () => {
      const res = await authFetch('/api/documents');
      if (!res.ok) throw new Error('Belgeler yüklenemedi');
      const data = await res.json();
      return data.documents as Doc[];
    },
    enabled: !!isAuthenticated,
    refetchInterval: (query) => {
      // keep polling while any doc is processing
      const docs = query.state.data as Doc[] | undefined;
      return docs?.some((d) => d.status === 'processing') ? 4000 : false;
    },
  });

  const pickAndUpload = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setUploadError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > MAX_SIZE) {
        setUploadError('Dosya 50 MB sınırını aşıyor');
        return;
      }
      const name = asset.name || 'Belge';
      const isPdf = name.toLowerCase().endsWith('.pdf') || asset.mimeType === 'application/pdf';
      const fileType = isPdf ? 'pdf' : 'pptx';

      setUploading(true);
      const up = await upload({
        reactNativeAsset: asset as unknown as Parameters<typeof upload>[0] extends never
          ? never
          : Parameters<typeof upload>[0] extends { reactNativeAsset: infer T }
            ? T
            : never,
      });
      if (up.error || !up.url) {
        setUploadError(up.error || 'Yükleme başarısız');
        return;
      }

      const res = await authFetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileUrl: up.url, title: name.replace(/\.[^.]+$/, ''), fileType }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setUploadError(err.error || 'Belge kaydedilemedi');
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      const data = await res.json();
      if (data.id) {
        router.push({ pathname: '/mode' as never, params: { documentId: data.id } });
      }
    } catch (e) {
      console.error(e);
      setUploadError('Yükleme sırasında hata oluştu');
    } finally {
      setUploading(false);
      busyRef.current = false;
    }
  }, [upload, queryClient, router]);

  const openDoc = useCallback(
    (doc: Doc) => {
      if (doc.status !== 'ready') return;
      router.push({ pathname: '/mode', params: { documentId: doc.id } });
    },
    [router]
  );

  if (!isReady) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  if (!isAuthenticated) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 32,
          gap: 16,
        }}
      >
        <Text style={{ color: colors.text, fontSize: 28, fontWeight: '700' }}>Vera</Text>
        <Text style={{ color: colors.muted, fontSize: 15, textAlign: 'center' }}>
          Belgelerinizi dinlemek için giriş yapın.
        </Text>
        <TouchableOpacity
          onPress={signIn}
          style={{
            backgroundColor: colors.accent,
            borderRadius: 16,
            paddingVertical: 16,
            paddingHorizontal: 48,
          }}
        >
          <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>Giriş yap</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const docs = docsQuery.data || [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
        <Text style={{ color: colors.text, fontSize: 30, fontWeight: '800' }}>Kütüphane</Text>
        <Text style={{ color: colors.muted, fontSize: 14, marginTop: 4 }}>
          PDF ve PowerPoint belgelerinizi dinleyin.
        </Text>
      </View>

      {uploadError && (
        <View
          style={{
            marginHorizontal: 20,
            backgroundColor: '#3A1D24',
            borderRadius: 12,
            padding: 12,
          }}
        >
          <Text style={{ color: colors.danger, fontSize: 13 }}>{uploadError}</Text>
        </View>
      )}

      <TouchableOpacity
        onPress={pickAndUpload}
        disabled={uploading}
        style={{
          marginHorizontal: 20,
          marginTop: 12,
          backgroundColor: colors.accent,
          borderRadius: 18,
          paddingVertical: 18,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          opacity: uploading ? 0.6 : 1,
        }}
      >
        {uploading ? <ActivityIndicator color="#fff" /> : <Plus size={24} color="#fff" />}
        <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>
          {uploading ? 'Yükleniyor…' : 'Belge ekle'}
        </Text>
      </TouchableOpacity>

      <FlatList
        data={docs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 12 }}
        refreshControl={
          <RefreshControl
            refreshing={docsQuery.isRefetching}
            onRefresh={() => docsQuery.refetch()}
            tintColor={colors.muted}
          />
        }
        ListEmptyComponent={
          !docsQuery.isLoading ? (
            <View style={{ alignItems: 'center', paddingVertical: 60, gap: 12 }}>
              <FileText size={48} color={colors.muted} />
              <Text style={{ color: colors.muted, fontSize: 15, textAlign: 'center' }}>
                Henüz belge yok.{'\n'}Yukarıdaki düğmeyle ilk belgenizi ekleyin.
              </Text>
            </View>
          ) : (
            <ActivityIndicator color={colors.accent} style={{ paddingVertical: 60 }} />
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => openDoc(item)}
            disabled={item.status !== 'ready'}
            style={{
              backgroundColor: colors.card,
              borderRadius: 18,
              padding: 18,
              opacity: item.status === 'error' ? 0.7 : 1,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  backgroundColor: colors.cardLight,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {item.file_type === 'pdf' ? (
                  <FileText size={24} color={colors.accent} />
                ) : (
                  <Presentation size={24} color={colors.warning} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={2}
                  style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}
                >
                  {item.title}
                </Text>
                <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
                  {item.file_type.toUpperCase()} · {item.page_count} sayfa
                </Text>
              </View>
              {item.status === 'ready' && <Play size={22} color={colors.accent} />}
            </View>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: 12,
              }}
            >
              <StatusBadge status={item.status} />
              {item.status === 'ready' && item.section_count > 0 && (
                <Text style={{ color: colors.muted, fontSize: 12 }}>
                  {item.section_count} bölüm
                </Text>
              )}
            </View>
            {item.status === 'error' && item.error_message && (
              <Text style={{ color: colors.danger, fontSize: 12, marginTop: 8 }}>
                {item.error_message}
              </Text>
            )}
          </TouchableOpacity>
        )}
      />
    </View>
  );
}
