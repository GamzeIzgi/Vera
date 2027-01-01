/**
 * Mode screen — Read / Explain / Abstract + options (same as the website's document page):
 * style, length, pages or sections, describe images, language, then "Listen now".
 */
import { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, Platform } from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Lightbulb, Zap, Check, Play, Square, CheckSquare } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRequireAuth } from '@/utils/auth/useAuth';
import { useTheme } from '@/utils/theme';
import {
  api,
  FILE_TYPE_LABEL,
  formatPages,
  LANGS,
  langName,
  MODE_INFO,
  PAGED_TYPES,
  parsePages,
  useNarrations,
  useUsage,
  type Mode,
} from '@/utils/vera';
import { Chip, ErrorBox, Header, PrimaryButton, SectionTitle, Select, UsageNote } from '@/components/ui';
import { ListenRow } from '@/components/ListenRow';

interface DocDetail {
  document: {
    id: string;
    title: string;
    file_type: string;
    page_count: number;
    language: string | null;
    page_selectable?: boolean;
    image_count?: number;
    parts?: { n: number; title: string }[] | null;
  };
  sections: unknown[];
}

const MODE_ICON = { read: BookOpen, explain: Lightbulb, abstract: Zap } as const;

export default function ModeScreen() {
  const { documentId } = useLocalSearchParams<{ documentId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { c } = useTheme();
  const { isAuthenticated, isReady } = useRequireAuth();
  const usage = useUsage().data;
  const podcastAllowed = usage ? usage.podcast : true;
  const noAllowance = usage ? usage.remainingSeconds !== null && usage.remainingSeconds <= 0 : false;

  const [mode, setMode] = useState<Mode>('explain');
  const [style, setStyle] = useState<'single' | 'podcast'>('single');
  const [podcastNote, setPodcastNote] = useState(false);
  const [length, setLength] = useState<'short' | 'normal' | 'full'>('normal');
  // 'auto' = the document's own language; Read in another language = translated.
  const [language, setLanguage] = useState<string>('auto');
  // "Describe images": per-mode default (Read off, Explain on) until the user changes it.
  const [imagesChoice, setImagesChoice] = useState<Partial<Record<Mode, boolean>>>({});
  const describeImages = imagesChoice[mode] ?? mode === 'explain';
  const [pageMode, setPageMode] = useState<'all' | 'some'>('all');
  const [pageSpec, setPageSpec] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const docQuery = useQuery({
    queryKey: ['document', documentId],
    queryFn: () => api<DocDetail>(`/api/documents/${documentId}`),
    enabled: !!documentId && !!isAuthenticated,
  });

  const doc = docQuery.data?.document;
  const docListens = (useNarrations().data ?? []).filter((n) => n.document_id === documentId);
  const paged = doc ? PAGED_TYPES.includes(doc.file_type) : true;
  const maxPage = doc?.page_count || 1;
  const pageCheck = pageMode === 'some' ? parsePages(pageSpec, maxPage) : { pages: null, error: null };
  const pageHintIsError = Boolean(pageSpec && pageCheck.error);
  let pageHint = 'A single page (5), a range (1-3) or both (1-3, 5).';
  if (pageHintIsError) pageHint = pageCheck.error || '';
  else if (pageCheck.pages)
    pageHint = `${pageCheck.pages.length} ${pageCheck.pages.length === 1 ? 'page' : 'pages'} selected`;

  const start = async () => {
    if (starting) return;
    if (pageMode === 'some' && pageCheck.error) {
      setError(!paged && !pageSpec ? 'Choose at least one section.' : pageCheck.error);
      return;
    }
    setStarting(true);
    setError(null);
    try {
      const res = await api<{ id: string }>('/api/narrations', {
        method: 'POST',
        body: JSON.stringify({
          documentId,
          mode,
          style: mode === 'explain' ? style : null,
          length: mode === 'explain' ? length : null,
          describeImages: mode === 'abstract' ? true : describeImages,
          pages: pageMode === 'some' ? pageSpec : null,
          language,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['usage'] });
      router.replace({ pathname: '/player' as never, params: { narrationId: res.id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start.');
    } finally {
      setStarting(false);
    }
  };

  if (!isReady || !isAuthenticated) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const languageOptions = [
    {
      value: 'auto',
      label: doc?.language ? `Document language (${langName(doc.language)})` : 'Document language',
    },
    ...LANGS.filter(([code]) => code !== doc?.language).map(([value, label]) => ({ value, label })),
  ];

  const subtitle = doc
    ? `${FILE_TYPE_LABEL[doc.file_type] ?? doc.file_type.toUpperCase()} · ${doc.page_count} ${
        paged ? (doc.page_count === 1 ? 'page' : 'pages') : doc.page_count === 1 ? 'section' : 'sections'
      }${doc.language ? ` · ${langName(doc.language)}` : ''}`
    : '';

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header title={doc?.title || '…'} subtitle={subtitle} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 22 }}
      >
        {docQuery.isError && <ErrorBox message={(docQuery.error as Error).message} />}

        {docListens.length > 0 && (
          <View style={{ gap: 8 }}>
            <SectionTitle>Your listens of this document</SectionTitle>
            {docListens.slice(0, 3).map((n) => (
              <ListenRow key={n.id} n={n} showDocument={false} />
            ))}
            {docListens.length > 3 && (
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/listens' as never, params: { documentId } })}
                style={{ padding: 4 }}
              >
                <Text style={{ color: c.accentText, fontSize: 14, fontWeight: '700' }}>
                  All {docListens.length} listens of this document
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={{ gap: 12 }}>
          <SectionTitle>{docListens.length > 0 ? 'Make a new listen' : 'How would you like to listen?'}</SectionTitle>
          {(Object.keys(MODE_INFO) as Mode[]).map((key) => {
            const selected = mode === key;
            const Icon = MODE_ICON[key];
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setMode(key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 14,
                  backgroundColor: selected ? c.accentSoft : c.card,
                  borderRadius: 18,
                  padding: 16,
                  borderWidth: 2,
                  borderColor: selected ? c.accent : 'transparent',
                }}
              >
                <View
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    backgroundColor: c.cardLight,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon size={24} color={selected ? c.accentText : c.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>{MODE_INFO[key].name}</Text>
                  <Text style={{ color: c.muted, fontSize: 13, marginTop: 2, lineHeight: 18 }}>
                    {MODE_INFO[key].desc}
                  </Text>
                </View>
                {selected && <Check size={22} color={c.accentText} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {mode === 'explain' && (
          <>
            <View>
              <SectionTitle>Style</SectionTitle>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Chip label="Single narrator" selected={style === 'single'} onPress={() => setStyle('single')} />
                <Chip
                  label={`Podcast (two hosts)${podcastAllowed ? '' : ' · Plus'}`}
                  selected={style === 'podcast'}
                  onPress={() => (podcastAllowed ? setStyle('podcast') : setPodcastNote(true))}
                />
              </View>
              {!podcastAllowed && podcastNote && (
                <TouchableOpacity onPress={() => router.push('/plans' as never)}>
                  <Text style={{ color: c.muted, fontSize: 12, marginTop: 8 }}>
                    The two-host podcast is part of the trial week and the Plus and Pro plans.{' '}
                    <Text style={{ color: c.accentText, fontWeight: '700' }}>See plans</Text>
                  </Text>
                </TouchableOpacity>
              )}
            </View>
            <View>
              <SectionTitle>Length</SectionTitle>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Chip label="Short" selected={length === 'short'} onPress={() => setLength('short')} />
                <Chip label="Normal" selected={length === 'normal'} onPress={() => setLength('normal')} />
                <Chip label="Full" selected={length === 'full'} onPress={() => setLength('full')} />
              </View>
            </View>
          </>
        )}

        {doc && doc.page_selectable !== false && maxPage > 1 && (
          <View>
            <SectionTitle note={`(${maxPage} ${paged ? 'pages' : 'sections'})`}>
              {paged ? 'Pages' : 'Sections'}
            </SectionTitle>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Chip
                label="All"
                selected={pageMode === 'all'}
                onPress={() => {
                  setPageMode('all');
                  setError(null);
                }}
              />
              <Chip
                label={paged ? 'Selected pages' : 'Selected sections'}
                selected={pageMode === 'some'}
                onPress={() => setPageMode('some')}
              />
            </View>

            {pageMode === 'some' && !paged && doc.parts && (
              <View style={{ marginTop: 10, backgroundColor: c.card, borderRadius: 14, padding: 6 }}>
                {doc.parts.map((p) => {
                  const on = (pageCheck.pages ?? []).includes(p.n);
                  const Box = on ? CheckSquare : Square;
                  return (
                    <TouchableOpacity
                      key={p.n}
                      onPress={() => {
                        const set = new Set(pageCheck.pages ?? []);
                        if (on) set.delete(p.n);
                        else set.add(p.n);
                        setPageSpec(formatPages([...set].sort((a, b) => a - b)));
                        setError(null);
                      }}
                      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 10 }}
                    >
                      <Box size={20} color={on ? c.accentText : c.muted} />
                      <Text style={{ flex: 1, color: c.text, fontSize: 14 }}>
                        <Text style={{ color: c.muted }}>{p.n}. </Text>
                        {p.title}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            {pageMode === 'some' && !paged && doc.parts && (
              <Text style={{ color: pageSpec ? c.muted : c.danger, fontSize: 12, marginTop: 6 }}>
                {pageCheck.pages
                  ? `${pageCheck.pages.length} ${pageCheck.pages.length === 1 ? 'section' : 'sections'} selected`
                  : 'Choose at least one section.'}
              </Text>
            )}

            {pageMode === 'some' && (paged || !doc.parts) && (
              <View style={{ marginTop: 10 }}>
                <TextInput
                  value={pageSpec}
                  onChangeText={(t) => {
                    setPageSpec(t);
                    setError(null);
                  }}
                  placeholder="e.g. 1-3, 5, 8"
                  placeholderTextColor={c.muted}
                  // Digits plus "-" and "," (a pure number pad has no dash or comma).
                  keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
                  autoCorrect={false}
                  autoCapitalize="none"
                  spellCheck={false}
                  style={{
                    borderRadius: 14,
                    borderWidth: 1.5,
                    borderColor: pageHintIsError ? c.danger : c.line,
                    backgroundColor: c.card,
                    color: c.text,
                    fontSize: 16,
                    paddingHorizontal: 16,
                    paddingVertical: 14,
                  }}
                />
                <Text style={{ color: pageHintIsError ? c.danger : c.muted, fontSize: 12, marginTop: 6 }}>
                  {pageHint}
                </Text>
              </View>
            )}
          </View>
        )}

        {doc && (doc.image_count ?? 0) > 0 && mode !== 'abstract' && (
          <View>
            <SectionTitle note={`(${doc.image_count} ${doc.file_type === 'pdf' ? 'page images' : 'images/charts'})`}>
              Describe images
            </SectionTitle>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Chip
                label="On"
                selected={describeImages}
                onPress={() => setImagesChoice((x) => ({ ...x, [mode]: true }))}
              />
              <Chip
                label="Off"
                selected={!describeImages}
                onPress={() => setImagesChoice((x) => ({ ...x, [mode]: false }))}
              />
            </View>
            <Text style={{ color: c.muted, fontSize: 12, marginTop: 8, lineHeight: 17 }}>
              Charts, diagrams and photos are briefly described aloud. The first listen takes a few extra
              seconds to prepare.
            </Text>
          </View>
        )}

        {doc && (doc.image_count ?? 0) === 0 && doc.file_type !== 'images' && (
          <Text style={{ color: c.muted, fontSize: 12, marginTop: -8 }}>
            No charts or images were found in this document, so there is nothing to describe.
          </Text>
        )}
        {doc && (doc.image_count ?? 0) > 0 && mode === 'abstract' && (
          <Text style={{ color: c.muted, fontSize: 12, marginTop: -8 }}>
            Abstract always takes the charts and images into account.
          </Text>
        )}

        <View>
          <SectionTitle>{mode === 'read' ? 'Read in' : 'Listening language'}</SectionTitle>
          <Select
            title={mode === 'read' ? 'Read in' : 'Listening language'}
            value={language}
            options={languageOptions}
            onChange={setLanguage}
          />
          {mode === 'read' && language !== 'auto' && (
            <Text style={{ color: c.muted, fontSize: 12, marginTop: 8 }}>
              The text is translated into {langName(language)} and then read aloud. Preparing takes a little
              longer.
            </Text>
          )}
        </View>

        {(doc?.file_type === 'pptx' || doc?.file_type === 'docx') && (
          <View style={{ backgroundColor: c.accentSoft, borderRadius: 14, padding: 14, gap: 4 }}>
            <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>
              {doc.file_type === 'pptx' ? 'Want to see your slides too?' : 'Want to see the pages too?'}
            </Text>
            <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19 }}>
              Pages are shown while you listen for PDFs and photos. Save this file as a PDF and add it again to see
              them here.
            </Text>
          </View>
        )}

        <ErrorBox message={error} />
        <UsageNote />
        <PrimaryButton
          label={starting ? 'Starting…' : 'Listen now'}
          onPress={() => void start()}
          disabled={!doc || noAllowance}
          busy={starting}
          icon={<Play size={20} color={c.onAccent} />}
        />
      </ScrollView>
    </View>
  );
}
