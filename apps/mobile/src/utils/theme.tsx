/**
 * Light / dark theme. Same colours as the website (apps/web/src/app/global.css).
 * The choice ("system", "light" or "dark") is saved on the device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

export type ThemePref = 'system' | 'light' | 'dark';

export interface Palette {
  bg: string;
  card: string;
  cardLight: string;
  line: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  onAccent: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  success: string;
}

const dark: Palette = {
  bg: '#0B0F14',
  card: '#151C26',
  cardLight: '#1E2836',
  line: '#2E3A4D',
  text: '#F2F5F7',
  muted: '#8A94A6',
  accent: '#85CED1',
  accentText: '#85CED1',
  accentSoft: '#1B3538',
  onAccent: '#0B0F14',
  danger: '#FF5A6E',
  dangerSoft: '#3A1D24',
  warning: '#F5B759',
  success: '#3ECF8E',
};

const light: Palette = {
  bg: '#F6F7F9',
  card: '#FFFFFF',
  cardLight: '#ECEFF4',
  line: '#D5DBE4',
  text: '#141A2B',
  muted: '#59627A',
  accent: '#85CED1',
  accentText: '#1F6B70',
  accentSoft: '#E1F3F4',
  onAccent: '#0B0F14',
  danger: '#C8283E',
  dangerSoft: '#FCE8EB',
  warning: '#9A6200',
  success: '#1C8A5A',
};

const STORAGE_KEY = 'vera-theme';

interface ThemeValue {
  c: Palette;
  scheme: 'light' | 'dark';
  pref: ThemePref;
  setPref: (p: ThemePref) => void;
}

const ThemeContext = createContext<ThemeValue>({
  c: dark,
  scheme: 'dark',
  pref: 'system',
  setPref: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('system');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (v === 'light' || v === 'dark' || v === 'system') setPrefState(v);
      })
      .catch(() => {});
  }, []);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(STORAGE_KEY, p).catch(() => {});
  }, []);

  const scheme: 'light' | 'dark' = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
  const value = useMemo(
    () => ({ c: scheme === 'light' ? light : dark, scheme, pref, setPref }),
    [scheme, pref, setPref]
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
