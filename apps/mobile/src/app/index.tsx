/**
 * Library — list of user's documents + upload button.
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
  UserCircle,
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
  accent: '#85CED1',
  danger: '#FF5A6E',
  success: '#3ECF8E',
  warning: '#F5B759',
};

const MAX_SIZE = 25 * 1024 * 1024; // 25 MB, same as the web app
const MAX_PROXY_SIZE = 4 * 1024 * 1024; // larger files must go straight to storage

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
    processing: { label: 'Processing', color: colors.warning, Icon: Clock },
    ready: { label: 'Ready', color: colors.success, Icon: CheckCircle2 },
    error: { label: 'Error', color: colors.danger, Icon: AlertCircle },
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
      if (!res.ok) throw new Error('Could not load documents');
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
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/plain',
          'text/markdown',
          'application/rtf',
          'text/rtf',
          'image/*',
        ],
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const isPhoto = (a: { name?: string | null; mimeType?: string | null }) =>
        (a.mimeType ?? '').startsWith('image/') ||
        /\.(jpe?g|png|webp|heic|heif)$/i.test(a.name ?? '');
      // Photos of pages → one document, one page per photo (read with OCR).
      if (result.assets.every(isPhoto)) {
        const photos = result.assets.slice(0, 30);
        setUploading(true);
        const fileUrls: string[] = [];
        for (const photo of photos) {
          const pre = await authFetch('/api/upload/presign', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: photo.name || 'photo.jpg',
              size: photo.size ?? 1,
            }),
          });
          const p = await pre.json().catch(() => ({}));
          if (!pre.ok || !p.uploadUrl) {
            setUploadError(p.error || 'The photo could not be uploaded.');
            return;
          }
          const blob = await (await fetch(photo.uri)).blob();
          const put = await fetch(p.uploadUrl, { method: 'PUT', body: blob });
          if (!put.ok) {
            setUploadError('The photo could not be sent to storage. Check your connection and try again.');
            return;
          }
          fileUrls.push(p.fileUrl);
        }
        const res = await authFetch('/api/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileType: 'images', fileUrls }),
        });
        const data = await res.json().catch(() => ({}));
        await queryClient.invalidateQueries({ queryKey: ['documents'] });
        if (!res.ok || data.status !== 'ready') {
          setUploadError(data.error || 'No text could be read from the photos.');
          return;
        }
        router.push({ pathname: '/mode' as never, params: { documentId: data.id } });
        return;
      }
      if (result.assets.length > 1) {
        setUploadError('Choose one document at a time, or several photos of pages.');
        return;
      }
      const asset = result.assets[0];
      if (asset.size && asset.size > MAX_SIZE) {
        setUploadError('The file is too large. The maximum is 25 MB.');
        return;
      }
      const name = asset.name || 'Document';
      const lower = name.toLowerCase();
      const fileType =
        ['pdf', 'pptx', 'docx', 'txt', 'md', 'rtf'].find((t) => lower.endsWith(`.${t}`)) ??
        (asset.mimeType === 'application/pdf' ? 'pdf' : null);
      if (!fileType) {
        setUploadError('Supported files: PDF, Word (.docx), PowerPoint (.pptx), TXT, Markdown, RTF and photos.');
        return;
      }

      setUploading(true);
      // Straight to storage (R2) with a presigned URL, so files over 4 MB work too.
      let fileUrl: string | null = null;
      try {
        const pre = await authFetch('/api/upload/presign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: name, size: asset.size ?? 0 }),
        });
        const p = await pre.json().catch(() => ({}));
        if ([400, 401, 413].includes(pre.status)) {
          setUploadError(p.error || 'The file could not be uploaded.');
          return;
        }
        if (pre.ok && p.uploadUrl && p.fileUrl) {
          const blob = await (await fetch(asset.uri)).blob();
          const put = await fetch(p.uploadUrl, { method: 'PUT', body: blob });
          if (put.ok) fileUrl = p.fileUrl;
        }
      } catch (e) {
        console.warn('Direct upload failed', e);
      }
      if (!fileUrl && (asset.size ?? 0) > MAX_PROXY_SIZE) {
        setUploadError('The file could not be sent to storage. Check your connection and try again.');
        return;
      }
      const up = fileUrl ? { url: fileUrl, error: null } : await upload({
        reactNativeAsset: asset as unknown as Parameters<typeof upload>[0] extends never
          ? never
          : Parameters<typeof upload>[0] extends { reactNativeAsset: infer T }
            ? T
            : never,
      });
      if (up.error || !up.url) {
        setUploadError(up.error || 'Upload failed');
        return;
      }

      const res = await authFetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileUrl: up.url, title: name.replace(/\.[^.]+$/, ''), fileType }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setUploadError(err.error || 'Could not save the document');
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      const data = await res.json();
      if (data.id) {
        router.push({ pathname: '/mode' as never, params: { documentId: data.id } });
      }
    } catch (e) {
      console.error(e);
      setUploadError('Something went wrong during the upload');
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
          Sign in to listen to your documents.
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
          <Text style={{ color: '#0B0F14', fontSize: 17, fontWeight: '700' }}>Sign in</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const docs = docsQuery.data || [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.text, fontSize: 30, fontWeight: '800' }}>Library</Text>
          <TouchableOpacity
            onPress={() => router.push('/account' as never)}
            accessibilityLabel="My account"
            style={{ padding: 6 }}
          >
            <UserCircle size={28} color={colors.muted} />
          </TouchableOpacity>
        </View>
        <Text style={{ color: colors.muted, fontSize: 14, marginTop: 4 }}>
          Listen to your documents and web articles.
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
        {uploading ? <ActivityIndicator color="#0B0F14" /> : <Plus size={24} color="#0B0F14" />}
        <Text style={{ color: '#0B0F14', fontSize: 18, fontWeight: '700' }}>
          {uploading ? 'Uploading…' : 'Add document'}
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
                No documents yet.{'\n'}Add your first one with the button above.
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
                  {item.file_type.toUpperCase()} · {item.page_count} pages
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
                  {item.section_count} sections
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
