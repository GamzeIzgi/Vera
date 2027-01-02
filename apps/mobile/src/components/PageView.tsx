/**
 * The page being heard, above the player's controls. Shows the page full width and moves
 * down with the audio; tap for the whole page. Pages without a picture (only the first 30
 * have one) and documents that are not PDFs or photos show nothing.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Modal, Pressable, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/utils/theme';
import { api } from '@/utils/vera';
import { useT } from '@/i18n';

interface PageSpan {
  page: number;
  image: string;
  from: number;
  fill: number;
}
interface ListenPages {
  parts: { idx: number; pages: PageSpan[] }[];
}

/** Pages of a listen. `partsKey` changes when a part gets ready; until the new
 *  answer is there, the old one stays (no flash). */
export function useListenPages(narrationId: string | undefined, partsKey: string, enabled: boolean) {
  return useQuery({
    queryKey: ['narration-pages', narrationId, partsKey],
    queryFn: () => api<ListenPages>(`/api/narrations/${narrationId}/pages`),
    enabled: !!narrationId && enabled,
    staleTime: Infinity,
    placeholderData: (old, query) => (query?.queryKey[1] === narrationId ? old : undefined),
    retry: 1,
  }).data;
}

/** The page at `position` (0–1 of the part) and how far down that page the audio is. */
export function pageAt(pages: PageSpan[] | undefined, position: number) {
  if (!pages?.length) return null;
  let i = 0;
  while (i + 1 < pages.length && pages[i + 1].from <= position) i++;
  if (position < pages[0].from) return null;
  const end = pages[i + 1]?.from ?? 1;
  const within = Math.min(1, Math.max(0, (position - pages[i].from) / Math.max(0.001, end - pages[i].from)));
  return { ...pages[i], next: pages[i + 1]?.image || null, within };
}

export function PageView({ page }: { page: NonNullable<ReturnType<typeof pageAt>> }) {
  const { t } = useT();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [ratio, setRatio] = useState(1.414); // height / width, until the picture is loaded
  const [failed, setFailed] = useState<string | null>(null);
  const width = win.width - 40;
  const height = Math.round(Math.min(270, win.height * 0.28));
  const shift = useRef(new Animated.Value(0)).current;

  // The next page is fetched early, so it is there when the voice gets to it.
  useEffect(() => {
    if (page.next) Image.prefetch(page.next).catch(() => {});
  }, [page.next]);

  // Keeps the line being heard near the middle, and never goes past the page's text.
  const textEnd = width * ratio * page.fill;
  const target = -Math.round(
    Math.max(0, Math.min(textEnd * page.within - height / 2, textEnd + 24 - height, width * ratio - height))
  );
  useEffect(() => {
    Animated.timing(shift, { toValue: target, duration: 900, useNativeDriver: true }).start();
  }, [shift, target]);

  // A picture that doesn't load (offline, for example): just the player.
  if (failed === page.image) return null;

  const label = t('Page {n}', { n: page.page });
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 14 }}>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="imagebutton"
        accessibilityLabel={`${label}. ${t('Show the whole page')}`}
        style={{ height, borderRadius: 14, overflow: 'hidden', backgroundColor: '#FFFFFF' }}
      >
        <Animated.View style={{ width, height: width * ratio, transform: [{ translateY: shift }] }}>
          <Image
            source={{ uri: page.image }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
            onLoad={() =>
              Image.getSize(
                page.image,
                (w, h) => w > 0 && setRatio(h / w),
                () => {}
              )
            }
            onError={() => setFailed(page.image)}
          />
        </Animated.View>
        <View
          style={{
            position: 'absolute',
            right: 10,
            bottom: 10,
            backgroundColor: 'rgba(13,19,34,0.82)',
            borderRadius: 999,
            paddingHorizontal: 11,
            paddingVertical: 5,
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>{label}</Text>
        </View>
      </Pressable>

      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 }}>
            <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>{label}</Text>
            <TouchableOpacity onPress={() => setOpen(false)} accessibilityLabel={t('Close')} style={{ padding: 12 }}>
              <X size={24} color={c.text} />
            </TouchableOpacity>
          </View>
          <ScrollView
            maximumZoomScale={4}
            minimumZoomScale={1}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
          >
            <Image
              source={{ uri: page.image }}
              style={{ width: win.width, height: win.width * ratio }}
              resizeMode="contain"
            />
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
