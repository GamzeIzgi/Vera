/**
 * Library — sign-in screen when signed out; otherwise add documents (files, photos,
 * camera, links), recent listens and the document list (same as the website).
 */
import { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as AppleAuthentication from 'expo-apple-authentication';
import { FileUp, Images, Camera, Link2, Trash2, UserCircle, Mail } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/utils/auth/useAuth';
import { appleSignInAvailable, signInWithApple, signInWithGoogle } from '@/utils/auth/social';
import { useTheme } from '@/utils/theme';
import { api, FILE_TYPE_LABEL, PAGED_TYPES, useNarrations, niceTitle } from '@/utils/vera';
import { belongsTo, useDownloads } from '@/utils/downloads';
import { ListenRow } from '@/components/ListenRow';
import { ErrorBox, PrimaryButton, UsageNote } from '@/components/ui';
import { AboutSections, Hero, LogoMark } from '@/components/About';
import { SampleCard } from '@/components/SampleCard';
import useUpload from '@/utils/useUpload';
import { ensureAiConsent } from '@/utils/aiConsent';
import { countStep } from '@/utils/count';
import { t, tn, tServer, useLang } from '@/i18n';

const MAX_SIZE = 25 * 1024 * 1024; // 25 MB, same as the web app
const MAX_PROXY_SIZE = 4 * 1024 * 1024; // larger files must go straight to storage
const MAX_PHOTOS = 30;
const FILE_TYPES = ['pdf', 'pptx', 'docx', 'txt', 'md', 'rtf'];

interface Doc {
  id: string;
  title: string;
  file_type: string;
  page_count: number;
  status: 'processing' | 'ready' | 'error';
  error_message: string | null;
}


type Asset = { uri: string; name: string; size?: number | null; mimeType?: string | null };

/** Uploads a file straight to storage (R2) with a presigned URL; returns its address. */
async function presignedUpload(asset: Asset): Promise<string> {
  const p = await api<{ uploadUrl?: string; fileUrl?: string }>('/api/upload/presign', {
    method: 'POST',
    body: JSON.stringify({ fileName: asset.name, size: asset.size ?? 1 }),
  });
  if (!p.uploadUrl || !p.fileUrl) throw new Error(t('Upload is not available right now.'));
  const blob = await (await fetch(asset.uri)).blob();
  const put = await fetch(p.uploadUrl, { method: 'PUT', body: blob });
  if (!put.ok) throw new Error(t('The file could not be sent to storage. Check your connection and try again.'));
  return p.fileUrl;
}

function SignInScreen() {
  useLang((s) => s.lang); // drawn again when the language changes
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { signIn, signUp } = useAuth();
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apple, setApple] = useState(false);
  const [stopSample, setStopSample] = useState(0);
  useEffect(() => {
    countStep('open');
    if (Platform.OS === 'ios') void appleSignInAvailable().then(setApple);
  }, []);

  const run = async (which: 'google' | 'apple') => {
    countStep('signin');
    setStopSample((n) => n + 1);
    setError(null);
    setBusy(which);
    try {
      await (which === 'google' ? signInWithGoogle() : signInWithApple());
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Sign-in failed.'));
    } finally {
      setBusy(null);
    }
  };

  const withEmail = (open: () => void) => {
    countStep('signin');
    setStopSample((n) => n + 1);
    open();
  };

  const outline = {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: c.line,
    backgroundColor: c.card,
    paddingVertical: 15,
    alignItems: 'center' as const,
    flexDirection: 'row' as const,
    justifyContent: 'center' as const,
    gap: 10,
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 22, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 40, gap: 12 }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <Hero />
      <View style={{ height: 4 }} />
      <SampleCard stopKey={stopSample} />
      <View style={{ height: 4 }} />

      {apple && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={
            scheme === 'dark'
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={16}
          onPress={() => !busy && void run('apple')}
          style={{ height: 54, opacity: busy === 'apple' ? 0.6 : 1 }}
        />
      )}
      <TouchableOpacity onPress={() => void run('google')} disabled={!!busy} style={outline}>
        {busy === 'google' && <ActivityIndicator color={c.text} />}
        <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>{t('Continue with Google')}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => withEmail(signIn)} disabled={!!busy} style={outline}>
        <Mail size={19} color={c.text} />
        <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>{t('Sign in with email')}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => withEmail(signUp)} disabled={!!busy} style={{ padding: 10, alignItems: 'center' }}>
        <Text style={{ color: c.accentText, fontSize: 15, fontWeight: '700' }}>{t('Create an account with email')}</Text>
      </TouchableOpacity>
      <ErrorBox message={error} />
      <AboutSections />
    </ScrollView>
  );
}

export default function LibraryScreen() {
  useLang((s) => s.lang); // drawn again when the language changes
  const { isAuthenticated, isReady, auth } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { c } = useTheme();
  const [upload] = useUpload();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const busyRef = useRef(false);

  const docsQuery = useQuery({
    queryKey: ['documents'],
    queryFn: () => api<{ documents: Doc[] }>('/api/documents').then((d) => d.documents),
    enabled: !!isAuthenticated,
    refetchInterval: (query) => {
      const docs = query.state.data as Doc[] | undefined;
      return docs?.some((d) => d.status === 'processing') ? 4000 : false;
    },
  });
  const narrationsQuery = useNarrations();
  const loadDownloads = useDownloads((st) => st.load);
  const downloads = useDownloads((st) => st.items);
  useEffect(() => {
    void loadDownloads();
  }, [loadDownloads]);
  // Copies on the phone follow the account: a deleted listen goes from here too.
  const downloadsLoaded = useDownloads((st) => st.loaded);
  const pruneDownloads = useDownloads((st) => st.prune);
  const userId = auth?.user?.id;
  useEffect(() => {
    if (!downloadsLoaded || !userId || !narrationsQuery.data) return;
    void pruneDownloads(narrationsQuery.data.map((n) => n.id), narrationsQuery.dataUpdatedAt, userId);
  }, [downloadsLoaded, userId, narrationsQuery.data, narrationsQuery.dataUpdatedAt, pruneDownloads]);

  const openMode = useCallback(
    (id: string) => router.push({ pathname: '/mode' as never, params: { documentId: id } }),
    [router]
  );

  /** Runs one add-document job with a busy label and a readable error. */
  const job = useCallback(
    async (label: string, fn: () => Promise<void>) => {
      if (busyRef.current) return;
      if (!(await ensureAiConsent(auth?.user?.id))) return;
      busyRef.current = true;
      setError(null);
      setBusy(label);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : t('Something went wrong.'));
      } finally {
        busyRef.current = false;
        setBusy(null);
        void queryClient.invalidateQueries({ queryKey: ['documents'] });
        void queryClient.invalidateQueries({ queryKey: ['usage'] });
      }
    },
    [queryClient, auth?.user?.id]
  );

  // Photos of printed pages → one document, one page per photo (read with OCR).
  const uploadPhotos = useCallback(
    async (photos: Asset[]) => {
      if (photos.length > MAX_PHOTOS) {
        throw new Error(t('Choose up to {n} photos at a time.', { n: MAX_PHOTOS }));
      }
      const fileUrls: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        setBusy(t('Uploading photo {a} of {b}…', { a: i + 1, b: photos.length }));
        fileUrls.push(await presignedUpload(photos[i]));
      }
      setBusy(t('Reading the pages…'));
      const doc = await api<{ id: string; status: string; error?: string | null }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({ fileType: 'images', fileUrls }),
      });
      if (doc.status !== 'ready') throw new Error(tServer(doc.error || 'No text could be read from the photos.'));
      openMode(doc.id);
    },
    [openMode]
  );

  const toAsset = (a: ImagePicker.ImagePickerAsset, i: number): Asset => ({
    uri: a.uri,
    name: a.fileName || `page-${i + 1}.${(a.mimeType ?? 'image/jpeg').includes('png') ? 'png' : 'jpg'}`,
    size: a.fileSize ?? 1,
    mimeType: a.mimeType,
  });

  const pickPhotos = () =>
    job(t('Opening photos…'), async () => {
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: MAX_PHOTOS,
        orderedSelection: true,
        quality: 0.8,
      });
      if (r.canceled || !r.assets?.length) return;
      await uploadPhotos(r.assets.map(toAsset));
    });

  const takePhotos = () =>
    job(t('Opening camera…'), async () => {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        throw new Error(t('Camera access is off. Turn it on in Settings → HeyVera to photograph pages.'));
      }
      const shots: Asset[] = [];
      // Take pages one after another until the user is done.
      for (;;) {
        const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
        if (r.canceled || !r.assets?.length) break;
        shots.push(toAsset(r.assets[0], shots.length));
        if (shots.length >= MAX_PHOTOS) break;
        const more = await new Promise<boolean>((resolve) =>
          Alert.alert(tn('{n} page taken', '{n} pages taken', shots.length), t('Photograph another page?'), [
            { text: t('Done'), onPress: () => resolve(false) },
            { text: t('Next page'), onPress: () => resolve(true) },
          ])
        );
        if (!more) break;
      }
      if (shots.length) await uploadPhotos(shots);
    });

  const pickFile = () =>
    job(t('Uploading…'), async () => {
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
      if (result.canceled || !result.assets?.length) return;
      const isPhoto = (a: { name?: string | null; mimeType?: string | null }) =>
        (a.mimeType ?? '').startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(a.name ?? '');
      if (result.assets.every(isPhoto)) {
        await uploadPhotos(result.assets.map((a) => ({ uri: a.uri, name: a.name, size: a.size, mimeType: a.mimeType })));
        return;
      }
      if (result.assets.length > 1) throw new Error(t('Choose one document at a time, or several photos of pages.'));
      const asset = result.assets[0];
      if (asset.size && asset.size > MAX_SIZE) throw new Error(t('The file is too large. The maximum is {mb} MB.', { mb: 25 }));
      const name = asset.name || 'Document';
      const lower = name.toLowerCase();
      const fileType =
        FILE_TYPES.find((t) => lower.endsWith(`.${t}`)) ?? (asset.mimeType === 'application/pdf' ? 'pdf' : null);
      if (!fileType) {
        throw new Error(t('Supported files: PDF, Word (.docx), PowerPoint (.pptx), TXT, Markdown, RTF and photos.'));
      }
      let fileUrl: string | null = null;
      try {
        fileUrl = await presignedUpload({ uri: asset.uri, name, size: asset.size });
      } catch (e) {
        if ((asset.size ?? 0) > MAX_PROXY_SIZE) throw e;
      }
      if (!fileUrl) {
        const up = await upload({ reactNativeAsset: asset as never });
        if (up.error || !up.url) throw new Error(t('Upload failed'));
        fileUrl = up.url;
      }
      setBusy(t('Reading the document…'));
      const doc = await api<{ id: string }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({ fileUrl, title: name.replace(/\.[^.]+$/, ''), fileType }),
      });
      if (doc.id) openMode(doc.id);
    });

  // A web page, a PDF/Word link, or a Google Docs/Slides share link.
  const addLink = () => {
    const url = link.trim();
    if (!url) return;
    void job(t('Reading the page…'), async () => {
      const doc = await api<{ id: string; status: string; error: string | null }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({ url }),
      });
      setLink('');
      if (doc.status !== 'ready') throw new Error(tServer(doc.error || 'The page could not be processed.'));
      openMode(doc.id);
    });
  };

  const remove = (kind: 'documents' | 'narrations', id: string, label: string) => {
    Alert.alert(
      kind === 'documents' ? t('Delete document?') : t('Delete listen?'),
      kind === 'documents'
        ? t('"{label}" and all of its listens will be deleted.', { label })
        : t('The listen "{label}" will be deleted.', { label }),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              // The document's listens, saved on this phone, go with it.
              const copies = Object.values(useDownloads.getState().items).filter((l) =>
                kind === 'documents' ? l.documentId === id : l.narrationId === id
              );
              await api(`/api/${kind}/${id}`, { method: 'DELETE' });
              for (const l of copies) await useDownloads.getState().remove(l.narrationId);
            } catch (e) {
              setError(e instanceof Error ? e.message : t('Could not delete'));
            }
            void queryClient.invalidateQueries({ queryKey: ['documents'] });
            void queryClient.invalidateQueries({ queryKey: ['narrations'] });
          },
        },
      ]
    );
  };

  if (!isReady) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  if (!isAuthenticated) return <SignInScreen />;

  const docs = docsQuery.data || [];
  const allNarrations = narrationsQuery.data || [];
  const narrations = allNarrations.slice(0, 3);
  const savedCount = Object.values(downloads).filter((l) => belongsTo(l, userId)).length;
  const offline = docsQuery.isError && !docsQuery.data;
  const listensPerDoc = new Map<string, number>();
  for (const n of allNarrations) listensPerDoc.set(n.document_id, (listensPerDoc.get(n.document_id) ?? 0) + 1);
  const smallButton = {
    flex: 1,
    backgroundColor: c.card,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: c.line,
    paddingVertical: 14,
    alignItems: 'center' as const,
    gap: 6,
    opacity: busy ? 0.5 : 1,
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 14 }}
        refreshControl={
          <RefreshControl
            refreshing={docsQuery.isRefetching}
            onRefresh={() => {
              void docsQuery.refetch();
              void narrationsQuery.refetch();
              void queryClient.invalidateQueries({ queryKey: ['usage'] });
            }}
            tintColor={c.muted}
          />
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <TouchableOpacity
            onPress={() => router.push('/home' as never)}
            accessibilityLabel={t('HeyVera home')}
            style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <LogoMark size={34} />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ flexShrink: 1, color: c.text, fontSize: 28, fontWeight: '800' }}
            >
              {t('Library')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push('/account' as never)}
            accessibilityLabel={t('My account')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6 }}
          >
            <UserCircle size={26} color={c.muted} />
            <Text style={{ color: c.muted, fontSize: 14, fontWeight: '600' }}>{t('My account')}</Text>
          </TouchableOpacity>
        </View>

        <PrimaryButton
          label={busy ?? t('Add document')}
          onPress={() => void pickFile()}
          busy={!!busy}
          icon={<FileUp size={22} color={c.onAccent} />}
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity onPress={() => void pickPhotos()} disabled={!!busy} style={smallButton}>
            <Images size={22} color={c.accentText} />
            <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>{t('Photos')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => void takePhotos()} disabled={!!busy} style={smallButton}>
            <Camera size={22} color={c.accentText} />
            <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>{t('Camera')}</Text>
          </TouchableOpacity>
        </View>
        <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>
          {t('PDF, Word, PowerPoint, TXT, Markdown, RTF or photos of pages · up to 25 MB')}
        </Text>
        <Text style={{ color: c.accentText, fontSize: 13, fontWeight: '600', textAlign: 'center' }}>
          {t('Want to see the pages while you listen? Add a PDF or photos.')}
        </Text>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              borderRadius: 16,
              borderWidth: 1.5,
              borderColor: c.line,
              backgroundColor: c.card,
              paddingHorizontal: 12,
            }}
          >
            <Link2 size={18} color={c.muted} />
            <TextInput
              value={link}
              onChangeText={setLink}
              onSubmitEditing={addLink}
              placeholder={t('Paste a link: article, PDF, Google Doc')}
              placeholderTextColor={c.muted}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              style={{ flex: 1, minWidth: 0, color: c.text, fontSize: 15, paddingVertical: 13 }}
            />
          </View>
          <TouchableOpacity
            onPress={addLink}
            disabled={!!busy || !link.trim()}
            style={{
              backgroundColor: c.cardLight,
              borderRadius: 16,
              paddingHorizontal: 18,
              justifyContent: 'center',
              opacity: busy || !link.trim() ? 0.5 : 1,
            }}
          >
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{t('Add')}</Text>
          </TouchableOpacity>
        </View>

        <ErrorBox message={error} />
        <UsageNote />

        {offline && (
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/listens' as never, params: { saved: '1' } })}
            style={{ backgroundColor: c.accentSoft, borderRadius: 14, padding: 14, gap: 4 }}
          >
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{t('You are offline')}</Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>
              {savedCount > 0
                ? tn(
                    '{n} listen is saved on this phone. Tap to listen.',
                    '{n} listens are saved on this phone. Tap to listen.',
                    savedCount
                  )
                : t('Listens you save for offline in the player can be played without a connection.')}
            </Text>
          </TouchableOpacity>
        )}

        {narrations.length > 0 && (
          <View style={{ gap: 8, marginTop: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: c.muted, fontSize: 15, fontWeight: '700' }}>{t('Recent listens')}</Text>
              <TouchableOpacity onPress={() => router.push('/listens' as never)} style={{ padding: 4 }}>
                <Text style={{ color: c.accentText, fontSize: 14, fontWeight: '700' }}>
                  {t('All listens')} ({allNarrations.length})
                </Text>
              </TouchableOpacity>
            </View>
            {narrations.map((n) => (
              <ListenRow key={n.id} n={n} />
            ))}
            {savedCount > 0 && (
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/listens' as never, params: { saved: '1' } })}
                style={{ padding: 4 }}
              >
                <Text style={{ color: c.muted, fontSize: 13 }}>
                  {tn('{n} saved for offline', '{n} saved for offline', savedCount)} ·{' '}
                  <Text style={{ color: c.accentText, fontWeight: '700' }}>{t('Show')}</Text>
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={{ gap: 10, marginTop: 8 }}>
          <Text style={{ color: c.muted, fontSize: 15, fontWeight: '700' }}>{t('Documents')}</Text>
          {docsQuery.isLoading ? (
            <ActivityIndicator color={c.accent} style={{ paddingVertical: 40 }} />
          ) : docsQuery.isError ? (
            offline ? null : <ErrorBox message={(docsQuery.error as Error).message} />
          ) : docs.length === 0 ? (
            <Text style={{ color: c.muted, fontSize: 15, textAlign: 'center', paddingVertical: 40 }}>
              {t('No documents yet. Add your first one with the buttons above.')}
            </Text>
          ) : (
            docs.map((d) => {
              const paged = PAGED_TYPES.includes(d.file_type);
              const statusColor = d.status === 'ready' ? c.success : d.status === 'error' ? c.danger : c.warning;
              return (
                <TouchableOpacity
                  key={d.id}
                  onPress={() => d.status === 'ready' && openMode(d.id)}
                  disabled={d.status !== 'ready'}
                  style={{ backgroundColor: c.card, borderRadius: 16, padding: 14, opacity: d.status === 'ready' ? 1 : 0.75 }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View
                      style={{
                        width: 50,
                        height: 50,
                        borderRadius: 12,
                        backgroundColor: c.cardLight,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ color: c.accentText, fontSize: 11, fontWeight: '800', paddingHorizontal: 5 }}
                      >
                        {t(FILE_TYPE_LABEL[d.file_type] ?? d.file_type.toUpperCase())}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={2} style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>
                        {niceTitle(d.title)}
                      </Text>
                      <Text style={{ color: c.muted, fontSize: 13, marginTop: 2 }}>
                        {paged
                          ? tn('{n} page', '{n} pages', Number(d.page_count))
                          : tn('{n} section', '{n} sections', Number(d.page_count))}
                        <Text style={{ color: statusColor }}>
                          {' · '}
                          {d.status === 'ready' ? t('Ready') : d.status === 'error' ? t('Error') : t('Processing')}
                        </Text>
                        {listensPerDoc.get(d.id) ? ` · ${tn('{n} listen', '{n} listens', listensPerDoc.get(d.id) ?? 0)}` : ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => remove('documents', d.id, d.title)}
                      accessibilityLabel={t('Delete document')}
                      style={{ padding: 8 }}
                    >
                      <Trash2 size={18} color={c.muted} />
                    </TouchableOpacity>
                  </View>
                  {d.status === 'error' && d.error_message && (
                    <Text style={{ color: c.danger, fontSize: 12, marginTop: 8 }}>{tServer(d.error_message)}</Text>
                  )}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}
