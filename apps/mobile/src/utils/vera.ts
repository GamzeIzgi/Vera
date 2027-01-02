/**
 * Shared helpers for the HeyVera screens (same rules and texts as the website).
 */
import { useQuery } from '@tanstack/react-query';
import { authFetch } from '@/utils/auth/getSession';
import { useAuthStore } from '@/utils/auth/store';
import { locale, t, tServer, useLang } from '@/i18n';
import { countStep } from '@/utils/count';

const NO_CONNECTION = 'No connection. Check your internet and try again.';
class NoConnection extends Error {
  readonly noConnection = true;
}
export const isNoConnection = (e: unknown) => e instanceof NoConnection;

/** "Jobs_Report_2027" → "Jobs Report 2027": file names without spaces break mid-word. */
export const niceTitle = (title: string) =>
  /\s/.test(title.trim()) ? title : title.replace(/_+/g, ' ').trim() || title;

/** Calls the web API with the signed-in user's token; throws with the server's message. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  let res: Response;
  try {
    res = await authFetch(path, { ...init, headers });
  } catch {
    throw new NoConnection(t(NO_CONNECTION));
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(tServer((data && data.error) || `Something went wrong (${res.status}).`));
  }
  if (path === '/api/documents' && init?.method === 'POST') countStep('document');
  return data as T;
}

export type Mode = 'read' | 'explain' | 'abstract';

export const MODE_INFO: Record<Mode, { name: string; tr: string; desc: string }> = {
  read: { name: 'Read', tr: 'Word for word', desc: 'Reads the text exactly as written.' },
  explain: {
    name: 'Explain',
    tr: 'Explained',
    desc: 'Walks you through the document part by part in plain language.',
  },
  abstract: {
    name: 'Abstract',
    tr: 'Summary',
    desc: 'A short briefing sized to the document (up to ~5 min): main message, key points, numbers.',
  },
};

// Languages Vera reads and speaks (same list as the server, api/utils/lang.ts).
export const LANGS: [string, string][] = [
  ['en', 'English'],
  ['tr', 'Turkish'],
  ['de', 'German'],
  ['fr', 'French'],
  ['es', 'Spanish'],
  ['it', 'Italian'],
  ['pt', 'Portuguese'],
  ['nl', 'Dutch'],
  ['pl', 'Polish'],
  ['id', 'Indonesian'],
];
export const langName = (code: string) => t(LANGS.find(([c]) => c === code)?.[1] ?? code);

export const FILE_TYPE_LABEL: Record<string, string> = {
  pdf: 'PDF',
  pptx: 'PPTX',
  docx: 'DOCX',
  txt: 'TXT',
  md: 'MD',
  rtf: 'RTF',
  web: 'WEB',
  images: 'PHOTOS',
};
export const PAGED_TYPES = ['pdf', 'pptx', 'images'];

export function fmtTime(sec: number | null | undefined): string {
  if (sec == null || !isFinite(sec)) return '–:––';
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// "1-3, 5" → sorted page numbers, or an error message (same rules as the server).
export function parsePages(spec: string, max: number): { pages: number[] | null; error: string | null } {
  const parts = spec
    .replace(/[–—]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .split(/[,;\s]+/)
    .filter(Boolean);
  if (parts.length === 0) return { pages: null, error: t('Enter page numbers, e.g. 1-3, 5') };
  const set = new Set<number>();
  for (const part of parts) {
    const m = part.match(/^(\d+)-(\d+)$/) || part.match(/^(\d+)$/);
    if (!m) return { pages: null, error: t('Invalid: "{part}"', { part }) };
    const a = Number(m[1]);
    const b = m[2] !== undefined ? Number(m[2]) : a;
    const [from, to] = a <= b ? [a, b] : [b, a];
    if (from < 1 || to > max) return { pages: null, error: t('Pages must be between 1 and {max}', { max }) };
    for (let p = from; p <= to; p++) set.add(p);
  }
  return { pages: [...set].sort((x, y) => x - y), error: null };
}

// [1,2,3,5] → "1-3, 5"
export function formatPages(pages: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    out.push(i === j ? `${pages[i]}` : `${pages[i]}-${pages[j]}`);
    i = j;
  }
  return out.join(', ');
}

export interface Usage {
  plan: 'trial' | 'free' | 'plus' | 'pro' | 'unlimited';
  limitSeconds: number | null;
  usedSeconds: number;
  remainingSeconds: number | null;
  periodEndsAt: string | null;
  podcast: boolean;
  textDownload: boolean;
  ocrPages: number;
  billing: {
    plan: 'plus' | 'pro' | null;
    interval: 'month' | 'year' | null;
    status: string | null;
    cancelAtPeriodEnd: boolean;
    renewsAt: string | null;
    store?: 'stripe' | 'app_store' | null;
  };
}

export function useUsage() {
  const signedIn = useAuthStore((s) => !!s.auth);
  return useQuery({
    queryKey: ['usage'],
    queryFn: () => api<Usage>('/api/usage'),
    staleTime: 30_000,
    enabled: signedIn,
  });
}

export function fmtAllowance(seconds: number): string {
  const min = Math.max(0, Math.floor(seconds / 60));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return t('{m} min', { m });
  return m === 0 ? t('{h} h', { h }) : t('{h} h {m} min', { h, m });
}

const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });

// One line about the plan, e.g. "Trial week: 2 h 40 min of new audio left, until 13 December."
export function usageLine(u: Usage): string | null {
  if (u.plan === 'unlimited' || u.remainingSeconds === null) return null;
  const left = fmtAllowance(u.remainingSeconds);
  const until = u.periodEndsAt ? fmtDay(u.periodEndsAt) : '';
  if (u.plan === 'trial') return t('Trial week: {left} of new audio left, until {until}.', { left, until });
  if (u.plan === 'plus' || u.plan === 'pro')
    return t('{plan}: {left} of new audio left this month (renews {until}).', {
      plan: u.plan === 'plus' ? 'Plus' : 'Pro',
      left,
      until,
    });
  return t('Free plan: {left} of new audio left this month (renews {until}).', { left, until });
}

export const PLAN_NAME: Record<Usage['plan'], string> = {
  trial: 'Trial week',
  free: 'Free',
  plus: 'Plus',
  pro: 'Pro',
  unlimited: 'Unlimited',
};

export interface NarrationItem {
  id: string;
  document_id: string;
  mode: Mode;
  style: string | null;
  language: string | null;
  created_at: string;
  document_title: string;
  ready_count: number | string;
  total_count: number | string;
  ready_duration: number | string | null;
}

export function useNarrations() {
  const signedIn = useAuthStore((s) => !!s.auth);
  return useQuery({
    queryKey: ['narrations'],
    queryFn: () => api<{ narrations: NarrationItem[] }>('/api/narrations').then((d) => d.narrations),
    enabled: signedIn,
  });
}

/** Also kept with saved listens, so it stays in English; shown with `showLabel`. */
export const listenLabel = (mode: Mode, style: string | null) =>
  mode === 'explain'
    ? `Explain · ${style === 'podcast' ? 'Podcast' : 'Single narrator'}`
    : `${MODE_INFO[mode]?.name ?? ''} · ${MODE_INFO[mode]?.tr ?? ''}`;

// Beside a listen the mode is a name ("Erklärung"), on the buttons an action ("Erklären").
const MODE_NOUN: Record<string, string> = { Explain: 'Explanation', Read: 'Reading', Abstract: 'Summary' };
/** "Explain · Podcast" in the app's language. */
export const showLabel = (label: string) => {
  if (useLang.getState().lang === 'en') return label;
  const parts = label.split(' · ').map((part) => t(MODE_NOUN[part] ?? part));
  return [...new Set(parts)].join(' · ');
};
