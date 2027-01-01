/**
 * Home — what HeyVera is, modes, who it is for, plans and questions
 * (the website's home page inside the app). Opened from the logo in the Library.
 */
import { ScrollView, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen } from 'lucide-react-native';
import { useTheme } from '@/utils/theme';
import { Header, PrimaryButton } from '@/components/ui';
import { AboutSections, Hero } from '@/components/About';
import { useT } from '@/i18n';

export default function HomeScreen() {
  const { t } = useT();
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: insets.bottom + 40, gap: 12 }}>
        <Hero>
          <PrimaryButton
            label={t('Open your library')}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            icon={<BookOpen size={20} color={c.onAccent} />}
            style={{ marginTop: 8 }}
          />
        </Hero>
        <AboutSections />
      </ScrollView>
    </View>
  );
}
