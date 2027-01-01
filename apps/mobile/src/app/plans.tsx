/**
 * Plans — Plus and Pro as App Store subscriptions (RevenueCat), with Apple's local
 * prices, "Restore purchases" and "Manage subscription" (App Store guideline 3.1).
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Stack } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { useRequireAuth } from '@/utils/auth/useAuth';
import { useTheme } from '@/utils/theme';
import { api, PLAN_NAME, useUsage, type Usage } from '@/utils/vera';
import {
  buy,
  loadStorePlans,
  manageSubscriptions,
  purchasesAvailable,
  restore,
  type IntervalKey,
  type PlanKey,
  type StorePlan,
} from '@/utils/purchases';
import { Chip, ErrorBox, Header, PrimaryButton, UsageNote } from '@/components/ui';
import { locale, useT } from '@/i18n';

const FEATURES: Record<PlanKey, string[]> = {
  plus: ['8 hours of new audio a month', 'Two-host podcast', 'Download the text as a Word file', 'Photos and scanned PDFs up to 30 pages'],
  pro: ['25 hours of new audio a month', 'Everything in Plus'],
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });

export default function PlansScreen() {
  const { t } = useT();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { isAuthenticated, isReady } = useRequireAuth();
  const usage = useUsage().data;
  const [plans, setPlans] = useState<StorePlan[] | null>(null);
  const [interval, setInterval] = useState<IntervalKey>('year');
  const [chosen, setChosen] = useState<PlanKey>('plus');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) return;
    setPlans(null);
    setLoadError(null);
    loadStorePlans()
      .then(setPlans)
      .catch((e) => {
        setLoadError(e instanceof Error ? e.message : String(e));
        setPlans([]);
      });
  }, [isAuthenticated, attempt]);

  // After Apple confirms: ask the server to read the new subscription.
  const refresh = async () => {
    const status = await api<Usage>('/api/billing/app-store/sync', { method: 'POST' });
    queryClient.setQueryData(['usage'], status);
    return status;
  };

  const subscribe = async () => {
    const p = plans?.find((x) => x.plan === chosen && x.interval === interval);
    if (!p) return;
    setError(null);
    setNotice(null);
    setBusy(t('Waiting for the App Store…'));
    try {
      if (!(await buy(p))) return;
      setBusy(t('Activating your plan…'));
      const s = await refresh();
      setNotice(
        s.plan === 'plus' || s.plan === 'pro'
          ? t('Thank you! {plan} is active.', { plan: PLAN_NAME[s.plan] })
          : t('Thank you! Your plan will be active in a moment.')
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t('The purchase did not go through.'));
    } finally {
      setBusy(null);
    }
  };

  const doRestore = async () => {
    setError(null);
    setNotice(null);
    setBusy(t('Restoring…'));
    try {
      await restore();
      const s = await refresh();
      setNotice(
        s.plan === 'plus' || s.plan === 'pro'
          ? t('{plan} restored.', { plan: PLAN_NAME[s.plan] })
          : t('No active subscription was found for your Apple ID.')
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Restore failed.'));
    } finally {
      setBusy(null);
    }
  };

  if (!isReady || !isAuthenticated) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const b = usage?.billing;
  const active = !!b?.plan && (b.status === 'active' || b.status === 'trialing' || b.status === 'past_due');
  const fromWeb = active && b?.store === 'stripe';
  const fromApple = active && b?.store === 'app_store';
  const priceOf = (plan: PlanKey, iv: IntervalKey) => plans?.find((x) => x.plan === plan && x.interval === iv)?.price;
  const selected = plans?.find((x) => x.plan === chosen && x.interval === interval);
  const link = (label: string, url: string) => (
    <TouchableOpacity onPress={() => void Linking.openURL(url)}>
      <Text style={{ color: c.muted, fontSize: 12, textDecorationLine: 'underline' }}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header title={t('Plans')} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <UsageNote showPlans={false} />

        {active && b?.plan && (
          <View style={{ backgroundColor: c.card, borderRadius: 16, padding: 16, gap: 6 }}>
            <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>
              {PLAN_NAME[b.plan]}, {b.interval === 'year' ? t('yearly') : t('monthly')}
            </Text>
            {b.renewsAt && (
              <Text style={{ color: c.muted, fontSize: 13 }}>
                {b.cancelAtPeriodEnd
                  ? t('Ends on {date}.', { date: fmtDate(b.renewsAt) })
                  : t('Renews on {date}.', { date: fmtDate(b.renewsAt) })}
              </Text>
            )}
            {fromWeb && (
              <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18 }}>
                {t('This plan was bought on the HeyVera website and is managed there.')}
              </Text>
            )}
            {fromApple && (
              <TouchableOpacity
                onPress={() => void manageSubscriptions().catch(() => {})}
                style={{ marginTop: 6, backgroundColor: c.cardLight, borderRadius: 12, paddingVertical: 11, alignItems: 'center' }}
              >
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{t('Manage subscription')}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {!fromWeb && (
          <>
            {!purchasesAvailable() ? (
              <Text style={{ color: c.muted, fontSize: 14 }}>{t('Subscriptions are not available in this version.')}</Text>
            ) : plans === null ? (
              <ActivityIndicator color={c.accent} style={{ paddingVertical: 30 }} />
            ) : plans.length === 0 ? (
              <View style={{ gap: 10 }}>
                <ErrorBox
                  message={
                    loadError
                      ? t('The plans could not be loaded from the App Store right now. Please try again later.')
                      : t('The plans are not available in the App Store in your country yet. Please try again later.')
                  }
                />
                {loadError && (
                  <Text selectable style={{ color: c.muted, fontSize: 12 }}>
                    {loadError}
                  </Text>
                )}
                <TouchableOpacity
                  onPress={() => setAttempt((n) => n + 1)}
                  style={{ backgroundColor: c.cardLight, borderRadius: 12, paddingVertical: 11, alignItems: 'center' }}
                >
                  <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>{t('Try again')}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Chip label={t('Yearly')} selected={interval === 'year'} onPress={() => setInterval('year')} />
                  <Chip label={t('Monthly')} selected={interval === 'month'} onPress={() => setInterval('month')} />
                </View>
                {(['plus', 'pro'] as PlanKey[]).map((p) => {
                  const on = chosen === p;
                  const current = fromApple && b?.plan === p && b?.interval === interval;
                  return (
                    <TouchableOpacity
                      key={p}
                      onPress={() => setChosen(p)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      style={{
                        backgroundColor: on ? c.accentSoft : c.card,
                        borderRadius: 18,
                        padding: 16,
                        borderWidth: 2,
                        borderColor: on ? c.accent : 'transparent',
                        gap: 4,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                        <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>{PLAN_NAME[p]}</Text>
                        <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>
                          {priceOf(p, interval) ?? '–'}
                          <Text style={{ color: c.muted, fontSize: 13, fontWeight: '400' }}>
                            {interval === 'year' ? t(' / year') : t(' / month')}
                          </Text>
                        </Text>
                      </View>
                      {current && <Text style={{ color: c.accentText, fontSize: 13, fontWeight: '700' }}>{t('Your current plan')}</Text>}
                      {FEATURES[p].map((f) => (
                        <View key={f} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                          <Check size={15} color={c.accentText} />
                          <Text style={{ color: c.muted, fontSize: 14 }}>{t(f)}</Text>
                        </View>
                      ))}
                    </TouchableOpacity>
                  );
                })}
                <ErrorBox message={error} />
                {notice && (
                  <View style={{ backgroundColor: c.accentSoft, borderRadius: 12, padding: 12 }}>
                    <Text style={{ color: c.text, fontSize: 14 }}>{notice}</Text>
                  </View>
                )}
                <PrimaryButton
                  label={
                    busy ??
                    (fromApple && b?.plan === chosen && b?.interval === interval
                      ? t('Your current plan')
                      : `${t(fromApple ? 'Switch to {plan}' : 'Subscribe to {plan}', { plan: PLAN_NAME[chosen] })}${selected ? ` · ${selected.price}` : ''}`)
                  }
                  onPress={() => void subscribe()}
                  busy={!!busy}
                  disabled={!selected || (fromApple && b?.plan === chosen && b?.interval === interval)}
                />
                <Text style={{ color: c.muted, fontSize: 12, lineHeight: 17 }}>
                  {t(
                    interval === 'year'
                      ? 'Payment is charged to your Apple ID. The subscription renews automatically at the same price for the same period (one year) unless you cancel at least 24 hours before the end of the current period. Manage or cancel it in your App Store account settings.'
                      : 'Payment is charged to your Apple ID. The subscription renews automatically at the same price for the same period (one month) unless you cancel at least 24 hours before the end of the current period. Manage or cancel it in your App Store account settings.'
                  )}
                </Text>
              </>
            )}
            <TouchableOpacity onPress={() => void doRestore()} disabled={!!busy} style={{ alignItems: 'center', padding: 8 }}>
              <Text style={{ color: c.accentText, fontSize: 15, fontWeight: '700' }}>{t('Restore purchases')}</Text>
            </TouchableOpacity>
          </>
        )}

        <View style={{ flexDirection: 'row', gap: 18, justifyContent: 'center' }}>
          {link(t('Terms of Use'), 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/')}
          {link(t('Privacy Policy'), 'https://heyvera.live/privacy')}
        </View>
      </ScrollView>
    </View>
  );
}
