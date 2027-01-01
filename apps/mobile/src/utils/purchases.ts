/**
 * In-app subscriptions (Apple) through RevenueCat. The RevenueCat user is our user id,
 * so the server can read the subscription (api/billing/app-store).
 * Products: heyvera_{plus|pro}_{monthly|yearly}; entitlements "plus" and "pro".
 */
import { Platform } from 'react-native';
import Purchases, { LOG_LEVEL, type PurchasesPackage } from 'react-native-purchases';
import { t } from '@/i18n';

const API_KEY = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUE_CAT_APP_STORE_API_KEY,
  android: process.env.EXPO_PUBLIC_REVENUE_CAT_PLAY_STORE_API_KEY,
});

let configured = false;
let currentUser: string | null = null;

export const purchasesAvailable = () => !!API_KEY && Platform.OS !== 'web';

/** Call whenever the signed-in user changes (null = signed out). */
export async function syncPurchasesUser(userId: string | null): Promise<void> {
  if (!purchasesAvailable()) return;
  try {
    if (!configured) {
      if (!userId) return;
      if (__DEV__) void Purchases.setLogLevel(LOG_LEVEL.DEBUG);
      Purchases.configure({ apiKey: API_KEY!, appUserID: userId });
      configured = true;
      currentUser = userId;
      return;
    }
    if (userId && userId !== currentUser) {
      await Purchases.logIn(userId);
      currentUser = userId;
    } else if (!userId && currentUser) {
      await Purchases.logOut().catch(() => {});
      currentUser = null;
    }
  } catch (e) {
    console.warn('RevenueCat setup failed', e);
  }
}

export type PlanKey = 'plus' | 'pro';
export type IntervalKey = 'month' | 'year';

export interface StorePlan {
  plan: PlanKey;
  interval: IntervalKey;
  pkg: PurchasesPackage;
  price: string;
}

/** The four subscriptions with Apple's local prices, or [] when the store is not reachable. */
export async function loadStorePlans(): Promise<StorePlan[]> {
  if (!configured) return [];
  const offerings = await Purchases.getOfferings();
  const pkgs = offerings.current?.availablePackages ?? [];
  const out: StorePlan[] = [];
  for (const pkg of pkgs) {
    const id = pkg.product.identifier.toLowerCase();
    const plan: PlanKey | null = id.includes('pro') ? 'pro' : id.includes('plus') ? 'plus' : null;
    if (!plan) continue;
    const interval: IntervalKey = /year|annual/.test(id) ? 'year' : 'month';
    out.push({ plan, interval, pkg, price: pkg.product.priceString });
  }
  return out;
}

/** Returns false if the user cancelled the Apple payment sheet. */
export async function buy(p: StorePlan): Promise<boolean> {
  try {
    await Purchases.purchasePackage(p.pkg);
    return true;
  } catch (e) {
    if ((e as { userCancelled?: boolean })?.userCancelled) return false;
    throw new Error((e as Error)?.message || t('The purchase did not go through.'));
  }
}

export async function restore(): Promise<void> {
  await Purchases.restorePurchases();
}

export async function manageSubscriptions(): Promise<void> {
  await Purchases.showManageSubscriptions();
}
