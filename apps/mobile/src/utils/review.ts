/**
 * Ask for an App Store rating at a good moment: after the person has really listened
 * (at least a minute) to three different listens. Apple's own sheet; iOS decides
 * whether to show it and caps it at three times a year. We ask at most every 120 days.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

const KEY = 'vera-review';
const LISTENS_BEFORE_ASKING = 3;
const DAYS_BETWEEN_ASKS = 120;

type State = { heard: string[]; askedAt?: number };

let busy = false;

export async function noteListened(narrationId: string): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const s: State = raw ? JSON.parse(raw) : { heard: [] };
    if (s.heard.includes(narrationId)) return;
    s.heard = [...s.heard, narrationId].slice(-20);
    const due = !s.askedAt || Date.now() - s.askedAt > DAYS_BETWEEN_ASKS * 864e5;
    if (s.heard.length >= LISTENS_BEFORE_ASKING && due && (await StoreReview.isAvailableAsync())) {
      s.askedAt = Date.now();
      s.heard = [];
      await AsyncStorage.setItem(KEY, JSON.stringify(s));
      await StoreReview.requestReview();
      return;
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // never let a rating prompt break playback
  } finally {
    busy = false;
  }
}
