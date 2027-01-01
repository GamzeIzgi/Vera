/**
 * Account — signed-in user, plan and listening time, appearance (light/dark),
 * sign out, delete account (App Store guideline 5.1.1(v)).
 */
import { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, Alert, ActivityIndicator, ScrollView, Linking } from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/utils/auth/useAuth';
import { authFetch } from '@/utils/auth/getSession';
import { useTheme, type ThemePref } from '@/utils/theme';
import { PLAN_NAME, useUsage } from '@/utils/vera';
import { Chip, Header, SectionTitle, Select, UsageNote } from '@/components/ui';
import { phoneLang, tServer, UI_LANGS, useLang, useT, type LangPref } from '@/i18n';

const ownName = (code: string) => UI_LANGS.find(([value]) => value === code)?.[1] ?? '';

export default function AccountScreen() {
  const { t } = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { auth, signOut } = useAuth();
  const { c: colors, pref, setPref } = useTheme();
  const usage = useUsage().data;
  const langPref = useLang((s) => s.pref);
  const setLangPref = useLang((s) => s.setPref);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const doSignOut = () => {
    signOut();
    queryClient.clear();
    router.replace('/');
  };

  const deleteAccount = () => {
    if (confirm !== 'DELETE' || busy) return;
    Alert.alert(
      t('Delete account?'),
      t('Your account, documents, listens and audio files will be permanently deleted.'),
      [
        { text: t('Cancel'), style: 'cancel' },
        {
          text: t('Delete'),
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              const res = await authFetch('/api/account', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ confirm: 'DELETE' }),
              });
              if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                Alert.alert(t('Error'), tServer(err.error || 'The account could not be deleted.'));
                return;
              }
              signOut();
              queryClient.clear();
              Alert.alert(t('Account deleted'), t('Your account and all of its data have been deleted.'));
              router.replace('/');
            } catch {
              Alert.alert(t('Error'), t('Check your connection and try again.'));
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const themes: [ThemePref, string][] = [
    ['system', t('Automatic')],
    ['light', t('Light')],
    ['dark', t('Dark')],
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header title={t('My account')} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: insets.bottom + 40 }}
      >
        <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 18, gap: 12 }}>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Signed in as')}</Text>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>
            {auth?.user?.email ?? ''}
          </Text>
          {usage && (
            <Text style={{ color: colors.muted, fontSize: 14 }}>
              {t('Plan:')} <Text style={{ color: colors.text, fontWeight: '700' }}>{t(PLAN_NAME[usage.plan])}</Text>
            </Text>
          )}
          <TouchableOpacity
            onPress={doSignOut}
            style={{ backgroundColor: colors.cardLight, borderRadius: 14, paddingVertical: 12, alignItems: 'center' }}
          >
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{t('Sign out')}</Text>
          </TouchableOpacity>
        </View>

        <UsageNote showPlans={false} />
        <TouchableOpacity
          onPress={() => router.push('/plans' as never)}
          style={{ backgroundColor: colors.accent, borderRadius: 14, paddingVertical: 14, alignItems: 'center' }}
        >
          <Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: '800' }}>
            {usage?.plan === 'plus' || usage?.plan === 'pro' ? t('Your plan') : t('Plans: Plus and Pro')}
          </Text>
        </TouchableOpacity>

        <View>
          <SectionTitle>{t('Language')}</SectionTitle>
          <Select
            title={t('Language')}
            value={langPref}
            options={[
              { value: 'system', label: t('Automatic ({language})', { language: ownName(phoneLang()) }) },
              ...UI_LANGS.map(([value, label]) => ({ value, label })),
            ]}
            onChange={(v) => setLangPref(v as LangPref)}
          />
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>
            {t('The language of the app. You choose the language you listen in for each document.')}
          </Text>
        </View>

        <View>
          <SectionTitle>{t('Appearance')}</SectionTitle>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {themes.map(([value, label]) => (
              <Chip key={value} label={label} selected={pref === value} onPress={() => setPref(value)} />
            ))}
          </View>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 8 }}>
            {t('Automatic follows your phone: light by day or dark, as set in iPhone Settings → Display & Brightness.')}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 18, justifyContent: 'center' }}>
          <TouchableOpacity onPress={() => void Linking.openURL('https://heyvera.live/privacy')}>
            <Text style={{ color: colors.muted, fontSize: 13, textDecorationLine: 'underline' }}>{t('Privacy')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => void Linking.openURL('https://heyvera.live/impressum')}>
            <Text style={{ color: colors.muted, fontSize: 13, textDecorationLine: 'underline' }}>{t('Impressum')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => void Linking.openURL('mailto:info@heyvera.live')}>
            <Text style={{ color: colors.muted, fontSize: 13, textDecorationLine: 'underline' }}>{t('Contact')}</Text>
          </TouchableOpacity>
        </View>

        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: 18,
            padding: 18,
            gap: 12,
            borderWidth: 1.5,
            borderColor: colors.dangerSoft,
          }}
        >
          <Text style={{ color: colors.danger, fontSize: 18, fontWeight: '800' }}>{t('Delete account')}</Text>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
            {t(
              'This permanently deletes your account and everything in it: your documents, listens, audio files and listening progress. This cannot be undone.'
            )}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>{t('Type DELETE to confirm')}</Text>
          <TextInput
            value={confirm}
            onChangeText={(t) => setConfirm(t.trim().toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            style={{
              backgroundColor: colors.bg,
              color: colors.text,
              borderWidth: 1.5,
              borderColor: colors.line,
              borderRadius: 12,
              paddingHorizontal: 14,
              paddingVertical: 12,
              fontSize: 16,
            }}
          />
          <TouchableOpacity
            onPress={deleteAccount}
            disabled={confirm !== 'DELETE' || busy}
            style={{
              backgroundColor: colors.danger,
              borderRadius: 14,
              paddingVertical: 14,
              alignItems: 'center',
              opacity: confirm !== 'DELETE' || busy ? 0.4 : 1,
            }}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>{t('Delete my account')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}
