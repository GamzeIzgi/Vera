/**
 * Counts how far new installs get: first open, sample played, sign-in tapped, first
 * document. Each step is sent once per install, without the sign-in, a user or a device id;
 * the server only keeps totals per day (apps/web/src/app/api/count). Which steps were sent
 * is remembered on the phone alone.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { fetch as plainFetch } from 'expo/fetch';
import { resolveAppURL } from './app-url';

type Step = 'open' | 'sample' | 'signin' | 'document';
const KEY = 'vera-steps';
let queue: Promise<void> = Promise.resolve();

export function countStep(step: Step) {
  if (__DEV__) return;
  queue = queue.then(() => send(step)).catch(() => {});
}

async function send(step: Step) {
  const sent: Step[] = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
  // Without a counted first open (people who were signed in before this version) nothing counts.
  if (sent.includes(step) || (step !== 'open' && !sent.includes('open'))) return;
  const base = process.env.EXPO_PUBLIC_APP_URL;
  const url = base ? resolveAppURL('/api/count', base) : null;
  if (!url) return;
  // The plain fetch: app-fetch would add the sign-in token.
  const res = await plainFetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ step, version: Constants.expoConfig?.version ?? '' }),
    credentials: 'omit',
  });
  if (res.ok) await AsyncStorage.setItem(KEY, JSON.stringify([...sent, step]));
}
