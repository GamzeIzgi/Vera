/**
 * Before the first document is sent for processing, the user is told that its content
 * goes to Google's Gemini AI service, and agrees (App Store guideline 5.1.2(i)).
 * The answer is remembered on this phone, per account.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Linking } from 'react-native';
import { t } from '@/i18n';

const key = (userId: string) => `vera-ai-consent-${userId}`;

export async function ensureAiConsent(userId: string | undefined): Promise<boolean> {
  if (!userId) return false;
  try {
    if ((await AsyncStorage.getItem(key(userId))) === 'yes') return true;
  } catch {}
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      t('Your documents and AI'),
      t(
        "To read your documents aloud, HeyVera sends their content (text, page images and photos) to Google's Gemini AI service, which reads the text, writes the narration and creates the audio. It is used only for this and is never shared with anyone else. You can delete your documents at any time."
      ),
      [
        {
          text: t('Privacy Policy'),
          onPress: () => {
            void Linking.openURL('https://heyvera.live/privacy');
            resolve(false);
          },
        },
        { text: t('Not now'), style: 'cancel', onPress: () => resolve(false) },
        {
          text: t('Agree'),
          onPress: () => {
            AsyncStorage.setItem(key(userId), 'yes').catch(() => {});
            resolve(true);
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}
