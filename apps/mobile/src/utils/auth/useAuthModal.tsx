/**
 * App code — preserve the public API and behavior described below.
 *
 * Shipped v2 <AuthModal /> — the modal that wraps the AuthWebView. It's
 * already mounted in app/_layout.tsx; DO NOT mount it again. The env-var
 * preflight (returns a "not configured" modal when EXPO_PUBLIC_APP_URL
 * is missing) is intentional — removing it turns
 * env-var misconfig into a silent "nothing happens" bug. The named export of
 * useAuthModal at the top is also load-bearing (user code imports it from
 * this file, not just from ./store).
 */
'use client';

import React from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { AuthWebView } from './AuthWebView';
import { useAuthModal, useAuthStore } from './store';
import { useT } from '@/i18n';

export { useAuthModal } from './store';

/**
 * This component renders a modal for authentication purposes.
 * To show it programmatically, you should either use the `useRequireAuth` hook or the `useAuthModal` hook.
 *
 * @example
 * ```js
 * import { useAuthModal } from '@/utils/useAuthModal';
 * function MyComponent() {
 * const { open } = useAuthModal();
 * return <Button title="Login" onPress={() => open({ mode: 'signin' })} />;
 * }
 * ```
 *
 * @example
 * ```js
 * import { useRequireAuth } from '@/utils/auth';
 * function MyComponent() {
 *   // automatically opens the auth modal if the user is not authenticated
 *   useRequireAuth();
 *   return <Text>Protected Content</Text>;
 * }
 *
 */
export const AuthModal = () => {
  const { t } = useT();
  const { auth } = useAuthStore();
  const { isOpen, mode, close } = useAuthModal();

  // Never mount the native modal when it is not in use. React Native's Modal
  // keeps its iOS presentation layer alive even when visible={false}, and a
  // lingering presentation layer can eat touches across the whole app with no
  // crash (facebook/react-native#50152, #54856). The visible prop below stays
  // as a second guard.
  if (!isOpen || auth) {
    return null;
  }

  const proxyURL = process.env.EXPO_PUBLIC_APP_URL;
  const baseURL = process.env.EXPO_PUBLIC_APP_URL;
  if (!proxyURL || !baseURL) {
    const missing = [!proxyURL && 'EXPO_PUBLIC_APP_URL']
      .filter(Boolean)
      .join(', ');
    console.error(`AuthModal: missing required env var(s): ${missing}. Auth cannot open.`);
    return (
      <Modal visible={isOpen && !auth} animationType="slide" presentationStyle="pageSheet">
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'white',
            padding: 24,
          }}
        >
          <Text style={{ marginBottom: 8, fontSize: 18, fontWeight: '600' }}>
            Auth is not configured
          </Text>
          <Text style={{ textAlign: 'center', fontSize: 14, color: '#4b5563' }}>
            Missing environment variable{missing.includes(',') ? 's' : ''}: {missing}. Set{' '}
            {missing.includes(',') ? 'them' : 'it'} in your .env and restart the app.
          </Text>
        </View>
      </Modal>
    );
  }

  return (
    <Modal
      visible={isOpen && !auth}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={close}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: '#fff' }}>
        <TouchableOpacity onPress={close} accessibilityLabel={t('Cancel')} style={{ padding: 14 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: '#1F6B70' }}>{t('Cancel')}</Text>
        </TouchableOpacity>
      </View>
      <View
        style={{
          flex: 1,
          backgroundColor: '#fff',
        }}
      >
        <AuthWebView mode={mode} proxyURL={proxyURL} baseURL={baseURL} />
      </View>
    </Modal>
  );
};

export default useAuthModal;
