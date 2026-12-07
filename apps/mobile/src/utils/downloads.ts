/**
 * Listens saved on the phone for offline listening. Audio files live in
 * Documents/downloads/<narrationId>/; the list (titles, parts, durations) is kept in
 * AsyncStorage so the Library and the player work without a connection.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';

const KEY = 'vera-downloads';

export interface SavedPart {
  idx: number;
  title: string;
  duration: number | null;
  file: string; // file name inside the listen's folder
}

export interface SavedListen {
  narrationId: string;
  documentId: string | null;
  documentTitle: string;
  label: string; // e.g. "Explain · Podcast"
  parts: SavedPart[];
  totalParts: number;
  savedAt: string;
}

interface DownloadsState {
  loaded: boolean;
  items: Record<string, SavedListen>;
  progress: Record<string, number>; // narrationId → parts saved so far while downloading
  load: () => Promise<void>;
  save: (listen: SavedListen) => Promise<void>;
  remove: (narrationId: string) => Promise<void>;
  setProgress: (narrationId: string, n: number | null) => void;
}

const folder = (narrationId: string) => new Directory(Paths.document, 'downloads', narrationId);

export const useDownloads = create<DownloadsState>((set, get) => ({
  loaded: false,
  items: {},
  progress: {},
  load: async () => {
    if (get().loaded) return;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      set({ items: raw ? JSON.parse(raw) : {}, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },
  save: async (listen) => {
    const items = { ...get().items, [listen.narrationId]: listen };
    set({ items });
    await AsyncStorage.setItem(KEY, JSON.stringify(items));
  },
  remove: async (narrationId) => {
    try {
      const dir = folder(narrationId);
      if (dir.exists) dir.delete();
    } catch {}
    const items = { ...get().items };
    delete items[narrationId];
    set({ items });
    await AsyncStorage.setItem(KEY, JSON.stringify(items));
  },
  setProgress: (narrationId, n) =>
    set((s) => {
      const progress = { ...s.progress };
      if (n === null) delete progress[narrationId];
      else progress[narrationId] = n;
      return { progress };
    }),
}));

/** Local address of a saved part, or null. */
export function localPartUri(listen: SavedListen | undefined, idx: number): string | null {
  const part = listen?.parts.find((p) => p.idx === idx);
  if (!part) return null;
  const f = new File(folder(listen!.narrationId), part.file);
  return f.exists ? f.uri : null;
}

/** Downloads every ready part (skips ones already saved). */
export async function downloadListen(
  meta: Omit<SavedListen, 'parts' | 'savedAt'>,
  segments: { idx: number; title: string; duration: number | null; audio_url: string | null; status: string }[]
): Promise<SavedListen> {
  const store = useDownloads.getState();
  const dir = folder(meta.narrationId);
  dir.create({ intermediates: true, idempotent: true });
  const existing = store.items[meta.narrationId]?.parts ?? [];
  const parts: SavedPart[] = [];
  let n = 0;
  for (const s of segments) {
    if (s.status !== 'ready' || !s.audio_url) continue;
    const ext = (s.audio_url.split('?')[0].match(/\.(mp3|m4a|aac|wav|ogg|opus)$/i)?.[1] ?? 'mp3').toLowerCase();
    const name = `${s.idx}.${ext}`;
    const target = new File(dir, name);
    if (!(existing.some((p) => p.idx === s.idx) && target.exists)) {
      await File.downloadFileAsync(s.audio_url, target, { idempotent: true });
    }
    parts.push({ idx: s.idx, title: s.title, duration: s.duration, file: name });
    store.setProgress(meta.narrationId, ++n);
  }
  const listen: SavedListen = { ...meta, parts, savedAt: new Date().toISOString() };
  await store.save(listen);
  store.setProgress(meta.narrationId, null);
  return listen;
}

export function savedSize(listen: SavedListen): number {
  let bytes = 0;
  for (const p of listen.parts) {
    try {
      const f = new File(folder(listen.narrationId), p.file);
      if (f.exists) bytes += f.size ?? 0;
    } catch {}
  }
  return bytes;
}
