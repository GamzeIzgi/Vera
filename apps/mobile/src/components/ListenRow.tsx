/**
 * One listen in a list: document, mode, how many parts are ready, length,
 * whether it is saved on the phone. Tap to play; trash to delete.
 */
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Play, Smartphone, Trash2 } from 'lucide-react-native';
import { useTheme } from '@/utils/theme';
import { api, fmtTime, langName, listenLabel, niceTitle, showLabel, type NarrationItem } from '@/utils/vera';
import { useDownloads } from '@/utils/downloads';
import { locale, useT } from '@/i18n';

const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });

export function ListenRow({ n, showDocument = true }: { n: NarrationItem; showDocument?: boolean }) {
  const { t, tn } = useT();
  const { c } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const saved = useDownloads((s) => !!s.items[n.id]);
  const removeDownload = useDownloads((s) => s.remove);
  const ready = Number(n.ready_count);
  const total = Number(n.total_count);
  const dur = Number(n.ready_duration || 0);

  const remove = () =>
    Alert.alert(t('Delete listen?'), t('This listen is deleted from your account and from this phone.'), [
      { text: t('Cancel'), style: 'cancel' },
      {
        text: t('Delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await api(`/api/narrations/${n.id}`, { method: 'DELETE' });
          } catch (e) {
            const message = e instanceof Error ? e.message : t('Please try again.');
            // Already gone from the account: only the copy on the phone is left to delete.
            if (!/not found/i.test(message) && message !== t('Narration not found')) {
              Alert.alert(t('The listen was not deleted'), message);
              return;
            }
          }
          await removeDownload(n.id);
          void queryClient.invalidateQueries({ queryKey: ['narrations'] });
        },
      },
    ]);

  return (
    <TouchableOpacity
      onPress={() => router.push({ pathname: '/player' as never, params: { narrationId: n.id } })}
      style={{ backgroundColor: c.card, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <View style={{ flex: 1 }}>
        {showDocument && (
          <Text numberOfLines={2} style={{ color: c.text, fontSize: 15, fontWeight: '600' }}>
            {niceTitle(n.document_title)}
          </Text>
        )}
        <Text style={{ color: showDocument ? c.muted : c.text, fontSize: showDocument ? 13 : 15, marginTop: 2, fontWeight: showDocument ? '400' : '600' }}>
          {showLabel(listenLabel(n.mode, n.style))}
          {n.language ? ` · ${langName(n.language)}` : ''}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <Text style={{ color: c.muted, fontSize: 12 }}>
            {fmtDay(n.created_at)} · {ready === total ? tn('{n} part', '{n} parts', total) : t('{a}/{b} parts ready', { a: ready, b: total })}
            {dur > 0 ? ` · ${fmtTime(dur)}` : ''}
          </Text>
          {saved && <Smartphone size={13} color={c.success} />}
        </View>
      </View>
      <TouchableOpacity onPress={remove} accessibilityLabel={t('Delete listen')} style={{ padding: 8 }}>
        <Trash2 size={18} color={c.muted} />
      </TouchableOpacity>
      <Play size={20} color={c.accentText} />
    </TouchableOpacity>
  );
}
