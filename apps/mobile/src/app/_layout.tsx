/**
 * This file is customizable BUT — do not remove:
 *   • `<AuthModal />` render (shipped v2 auth modal; removing it breaks
 *     signin/signup since useAuth().signIn() only flips state, not render)
 *   • `useAuth().initiate()` + `isReady` gate (loads persisted session from
 *     SecureStore — removing causes user to appear signed-out on app launch)
 *
 * Safe to change: the Stack routes, QueryClient config, splash behavior, the
 * wrapping providers, or to add nested providers around <Stack>.
 */
'use client';

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useAuth } from '@/utils/auth/useAuth';
import { AuthModal } from '@/utils/auth/useAuthModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { ThemeProvider, useTheme } from '@/utils/theme';
import { useAuthStore } from '@/utils/auth/store';
import { syncPurchasesUser } from '@/utils/purchases';
import { useLang } from '@/i18n';
void SplashScreen.preventAutoHideAsync();

export const unstable_settings = { initialRouteName: 'index' };

const SPLASH_TIMEOUT_MS = 10_000;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 30, // 30 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ThemedStack() {
  const { c, scheme } = useTheme();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: c.bg },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="mode" />
          <Stack.Screen name="player" />
          <Stack.Screen name="account" />
          <Stack.Screen name="home" />
          <Stack.Screen name="plans" />
          <Stack.Screen name="listens" />
        </Stack>
        <AuthModal />
      </View>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  const { initiate, isReady } = useAuth();
  const [timedOut, setTimedOut] = useState(false);
  // The chosen language, so the first screen is already in it.
  const loadLang = useLang((s) => s.load);
  const langLoaded = useLang((s) => s.loaded);

  useEffect(() => {
    initiate();
    void loadLang();
  }, [initiate, loadLang]);

  // In-app purchases follow the signed-in user.
  const userId = useAuthStore((st) => st.auth?.user?.id ?? null);
  useEffect(() => {
    if (isReady) void syncPurchasesUser(userId);
  }, [isReady, userId]);

  useEffect(() => {
    const timeout = setTimeout(() => setTimedOut(true), SPLASH_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if ((isReady && langLoaded) || timedOut) {
      void SplashScreen.hideAsync();
    }
  }, [isReady, langLoaded, timedOut]);

  if (!(isReady && langLoaded) && !timedOut) {
    return null;
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ThemedStack />
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
