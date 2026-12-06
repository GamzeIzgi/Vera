/**
 * Account — signed-in user, sign out, delete account (App Store guideline 5.1.1(v)).
 */
import { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/utils/auth/useAuth';
import { authFetch } from '@/utils/auth/getSession';

const colors = {
  bg: '#0B0F14',
  card: '#151C26',
  cardLight: '#1E2836',
  text: '#F2F5F7',
  muted: '#8A94A6',
  danger: '#FF5A6E',
  dangerSoft: '#3A1D24',
};

export default function AccountScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { auth, signOut } = useAuth();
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
      'Delete account?',
      'Your account, documents, listens and audio files will be permanently deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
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
                Alert.alert('Error', err.error || 'The account could not be deleted.');
                return;
              }
              signOut();
              queryClient.clear();
              Alert.alert('Account deleted', 'Your account and all of its data have been deleted.');
              router.replace('/');
            } catch {
              Alert.alert('Error', 'Check your connection and try again.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 }}>
        <TouchableOpacity onPress={() => router.back()} style={{ padding: 10 }}>
          <ChevronLeft size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>My account</Text>
      </View>

      <View style={{ padding: 20, gap: 20 }}>
        <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 18, gap: 12 }}>
          <Text style={{ color: colors.muted, fontSize: 13 }}>Signed in as</Text>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>
            {auth?.user?.email ?? ''}
          </Text>
          <TouchableOpacity
            onPress={doSignOut}
            style={{ backgroundColor: colors.cardLight, borderRadius: 14, paddingVertical: 12, alignItems: 'center' }}
          >
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>Sign out</Text>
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
          <Text style={{ color: colors.danger, fontSize: 18, fontWeight: '800' }}>Delete account</Text>
          <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>
            This permanently deletes your account and everything in it: your documents, listens,
            audio files and listening progress. This cannot be undone.
          </Text>
          <Text style={{ color: colors.muted, fontSize: 13 }}>Type DELETE to confirm</Text>
          <TextInput
            value={confirm}
            onChangeText={(t) => setConfirm(t.trim().toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            style={{
              backgroundColor: colors.bg,
              color: colors.text,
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
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>Delete my account</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
