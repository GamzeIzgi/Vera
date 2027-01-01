import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '@/i18n';

export default function NotFoundScreen() {
  const { t } = useT();
  return (
    <>
      <Stack.Screen options={{ title: t('Not found') }} />
      <View style={styles.container}>
        <Text style={styles.title}>{t("This screen doesn't exist.")}</Text>
        <Link href="/" style={styles.link}>
          {t('Go to the home screen')}
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111',
  },
  link: {
    marginTop: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#2e78b7',
  },
});
