#### Expo pages
- Expo pages should be used to build mobile apps.
- For video in Expo, use `VideoView` and `useVideoPlayer` from `expo-video`.
- Expo follows much of the same rules as react (not including animations). However, there are some additional rules you should follow:
- You are allowed to edit `expo.ios.bundleIdentifier` in `app.json`, but avoid doing so unless the user explicitly asks for it or has a good reason (e.g. matching an existing App Store Connect app they already own). Changing the bundle identifier disconnects the app from existing App Store Connect builds, TestFlight testers, and in-app purchase configuration, so confirm the user understands this before changing it.
- For images, you should always use the Image component from the 'expo-image' package.
- When the app uses remote media assets (images, audio, or video URLs), you should preload them on app startup so they feel instant. For images, use `Image.prefetch(url)` from `expo-image` in the root layout or a splash/loading screen. For audio/video, use `fetch(url)` to warm the cache. A good pattern is to call these prefetches inside a `useEffect` in the root `_layout.tsx`:
```tsx
import { useEffect } from 'react';
import { Image } from 'expo-image';

const ASSET_URLS = {
  images: ['https://example.com/hero.jpg', 'https://example.com/bg.png'],
  media: ['https://example.com/intro.mp4', 'https://example.com/sound.mp3'],
};

export default function RootLayout() {
  useEffect(() => {
    ASSET_URLS.images.forEach((url) => Image.prefetch(url));
    ASSET_URLS.media.forEach((url) => fetch(url));
  }, []);
  // ... rest of layout
}
```
- **Text-to-Speech (TTS):** Use the `expo-speech` package for text-to-speech. Import as `import * as Speech from 'expo-speech'` and use `Speech.speak(text, options)` to read text aloud. Note: `expo-speech-recognition` is a separate package for speech-to-text (voice input), not TTS.
- You should use StatusBar from 'expo-status-bar' to control the appearance of the status bar. If the screen background is white, you should set the StatusBar style to 'dark'. If the screen background is dark, you should set the StatusBar style to 'light'.
- You should avoid StyleSheet.create and instead use inline styles.
- In frontend/mobile code, call internal /api endpoints with relative paths (no host).
- Always examine the file path first to understand the navigation context.
- Before implementing any TextInput with keyboard handling, check if the app uses tab navigation. You can do this by checking if the current file is inside the (tabs) directory. If it is, do not use any of paddingAnimation, animateTo, handleInputFocus, or handleInputBlur. If not, then adding paddingAnimation and its supporting functions is appropriate. The reason for this is that the paddingAnimation will add extra padding to the bottom of the text view, but will not look right if the keyboard is open. This is not necessary if there is tab navigation however, since it handles bottom spacing already.
- If there is tab navigation (file is inside the (tabs) directory), do not add insets.bottom padding to the TextInput or its parent view.
- If the screen contains a TextInput, you should wrap the parent view in a KeyboardAvoidingAnimatedView component from @/components/KeyboardAvoidingAnimatedView.
Here is an example that combines both KeyboardAvoidingAnimatedView and paddingAnimation (note that paddingAnimation and its supporting functions are only used if there is no tab navigation):
```tsx

  import { useRef } from 'react';
  import { Animated, Platform, TextInput } from 'react-native';
  import { useSafeAreaInsets } from 'react-native-safe-area-context';
  import KeyboardAvoidingAnimatedView from '@/components/KeyboardAvoidingAnimatedView';
  export default function ScreenWithoutTabNavigation() {
    const insets = useSafeAreaInsets();
    const focusedPadding = 12; // Padding when input is focused

    const paddingAnimation = useRef(
    new Animated.Value(insets.bottom + focusedPadding)
  ).current;

  const animateTo = (value) => {
    Animated.timing(paddingAnimation, {
      toValue: value,
      duration: 200,
      useNativeDriver: true,
    }).start();
  };

  const handleInputFocus = () => {
    if (Platform.OS === 'web') {
      return;
    }
    // when the input is focused, you just want padding, without the insets
    animateTo(focusedPadding);
  };

  const handleInputBlur = () => {
    if (Platform.OS === 'web') {
      return;
    }
    animateTo(insets.bottom + focusedPadding);
  };

    return (
      <KeyboardAvoidingAnimatedView style={{ flex: 1 }} behavior="padding">
        <Animated.View style={{
          paddingBottom: paddingAnimation
        }}>
          <TextInput onFocus={handleInputFocus} onBlur={handleInputBlur} />
        </Animated.View>
      </KeyboardAvoidingAnimatedView>
    );
  }
  
```
- Use this implementation if there is no tab navigation and the TextInput or its parent view has a padding bottom that would have used insets.bottom.
- If there is tab navigation, you should only use the KeyboardAvoidingAnimatedView component with no special paddingBottom logic for the TextInput or its parent view.
- Unless Android is specifically requested, you should adhere to modern iOS design principles. For example, this means avoiding FABs and instead using a top-right button for actions.
- For icons, use lucide icons from 'lucide-react-native'.
Example:
```tsx
import { Home } from 'lucide-react-native';
<Home size={24} color="black" />
```
- You can use any Google Font on demand by using the `@expo-google-fonts/<font-slug>` package, where the slug is the font's family name in lower-case with spaces replaced by hyphens.
  - Import font variants from the same package using the `useFonts` hook pattern shown below.
Example:
```tsx
import { useFonts, Inter_400Regular } from '@expo-google-fonts/inter';
export default function Component() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
  });

  if (!loaded && !error) {
    return null;
  }
  return <Text style={{ fontFamily: 'Inter_400Regular' }}>This will show Inter 400 Regular font</Text>;
}
```

- You can also implement Drawer navigators or other React Navigation compatible navigators.
- For navigation between screens within a tab (e.g. list → detail), use a Stack layout inside that tab's directory.
#### Grid-to-Detail Patterns and Screen Transitions
IMPORTANT: If ANY of these apply, you MUST use react-native-screen-transitions:
- User requests: "gallery", "photo app", "image viewer", "portfolio"
- Any grid/list + detail view pattern (galleries, product catalogs, card collections, feeds)
- Navigation from grid → full-screen view
- Examples: "make a gallery app", "build an image browser", "create a photo viewer"
1. Use Stack navigation with `react-native-screen-transitions` — replace `<Stack>` with `<TransitionStack>` and `<Stack.Screen>` with `<TransitionStack.Screen>` in the _layout file
2. Set up the navigation structure FIRST (_layout file with TransitionStack) before building the UI screens
3. See the `react-native-screen-transitions` documentation for the full setup instructions
- DO NOT use Modal components for detail views in grid-to-detail patterns. Modals lack gesture-driven dismissal and shared element animations.
#### UI Timing During Transitions
When implementing grid-to-detail patterns with shared element transitions, UI controls (headers, overlays, buttons) should NOT animate in during the shared element transition — this creates a "floating from top" effect that feels janky.
- Start overlay UI controls as **invisible** (`useState(false)`)
- Use `setTimeout` to delay UI appearance until after the transition settles (typically 400ms)
- Fade in UI controls using `Animated.View` with opacity animation (200-300ms duration)
- Apply this to ALL overlay elements: headers, bottom bars, floating action buttons
Example pattern:
```jsx
const [showUI, setShowUI] = useState(false);
const uiOpacity = useRef(new Animated.Value(0)).current;
useEffect(() => {
  const timer = setTimeout(() => {
    setShowUI(true);
    Animated.timing(uiOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  }, 400);
  return () => clearTimeout(timer);
}, []);
// Render: {showUI && <Animated.View style={{ opacity: uiOpacity }}>...</Animated.View>}
```
#### Expo Layouts
- **Overlay UI Timing**: For screens with shared element transitions, overlay UI elements (headers, controls, FABs) should be invisible during transition and fade in after transition completes (~400ms delay). Use `useState(false)` + `setTimeout` + `Animated.View` with opacity animation.
- For ScrollViews with horizontal scrolling, add <ScrollView style={{ flexGrow: 0 }} horizontal /> to prevent stretching of the elements inside the ScrollView.
- useSafeAreaInsets should be used to ensure that the content on the screen is not obscured. SafeAreaView should be avoided in favor of using useSafeAreaInsets because it is more flexible and allows for better control over the layout.
- Typically, it is best for the top of the screen to maintain a consistent background color or image. As a result, it is often better to set the background color or image in the root component of the screen and then apply insets to children components as needed to ensure text or other pieces of UI are not obscured by the status bar or notch. For example:
```tsx
import { useSafeAreaInsets } from 'react-native-safe-area-context';
export default function Screen() {
const insets = useSafeAreaInsets();
return <View style={{ backgroundColor: 'white',  paddingTop: insets.top  }}>
    {/** example with scrollview */}
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: insets.bottom + 20 }} showsVerticalScrollIndicator={false}>
      <Text>Content</Text>
    </ScrollView>
  </View>
}
```
If attempting to use an image as the background at the top of the page, this will cause issues. The reason is that the image is created inline and the insets are not applied to the image. Instead, you should use a View with a background color or an Image with StyleSheet.absoluteFill and apply the insets to the parent View. For example:
```tsx
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image, View, Text, StyleSheet } from 'react-native';
export default function Screen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Image
        source={require('./path/to/image.png')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={100}
        pointerEvents="none"
      />
      <View style={{ marginTop: 200 }}>
        <Text>Content</Text>
      </View>
    </View>
  );
}
```
- When using a ScrollView, you should ensure that when content would overflow it (e.g. at the top of a list), that there is a border that breaks the color up.
- Tabs are a common way to navigate between different sections of an app. In expo-router, you can create a tab bar by creating a file named `_layout.tsx` in the directory where you want the tab bar to appear. Inside this file, you can use the `Tabs` component from `expo-router` to define the tabs and their corresponding screens. (Tabs usually have headerShown: false, see below about headers)
- iOS has strict guidelines about how tabs should look and behave. It is best to keep default sizing and spacing for tabs, as well as the default tab bar height. This ensures that the app looks and feels consistent with other iOS apps. Breaking this rule might lead to the user's app being rejected by the App Store.
- Tab screen name should directly reflect the relative path of the screen. For example, if the screen is at `/(tabs)/item/[id]`, then the tab screen name should be `item/[id]`. These dynamic paths should be included in the tab layout and hidden with option set to href: null as failing to do so will cause a visual bug. Keep this in mind when dealing with dynamic paths.
Example:
```tsx
import { Tabs } from 'expo-router';
import { Home, Settings } from 'lucide-react-native';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopWidth: 1,
          borderColor: '#E5E7EB',
          paddingTop: 4,
          // never set height for tabs, it is better for it to be automatically computed
        },
        tabBarActiveTintColor: '#000000',
        tabBarInactiveTintColor: '#6B6B6B',
        tabBarLabelStyle: {
          fontSize: 12,
        },
      }}
    >
      <Tabs.Screen
        name="home" // this will match the home.tsx file in the same directory
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Home color={color} size={24} />
          ),
        }}
      />
      <Tabs.Screen
        name="item/[id]" // this will match the item/[id].tsx file in the same directory
        options={{
          href: null, // this will hide the tab from the tab bar
        }}
      />
      <Tabs.Screen
        name="settings/index" // this will match the settings/index.tsx file relative to this _layout.tsx file
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => (
            <Settings color={color} size={24} />
          ),
        }}
      />
      {/** rest of the tabs here */}
    </Tabs>
  );
}
```
- The _layout.tsx file for tabs should generally be nested in the (tabs) directory. The root _layout.tsx generally handles other layouts that are more likely to be shared across the entire app (e.g. authentication or user state concerns).
- In general, _layout.tsx files can be used to define shared UI elements like tab bars across multiple screens inside the app.
- When modifying the _layout file and defining Tabs, you should ensure that all files adjacent to it are meant to be tabs. If not, those files should live outside of the app directory (e.g. in the apps/mobile/src/components directory) or if they are meant to be routed to, they may need to be in a different folder.
- Usually it is better to define the header of a screen inside of the screen's main component, rather than in the _layout.tsx file unless you want the header to be shared across all screens inside of the folder that contains the _layout.tsx file. However, this scenario is rare.

### Expo Entrypoint
- The main entrypoint for your Expo app is `app/index.tsx`. The template ships a placeholder `Index` that returns `null`.
- **When you create a `(tabs)` structure, delete `app/index.tsx` instead of editing it.** Route groups like `(tabs)` are stripped from URL resolution, so `app/(tabs)/index.tsx` already maps to `/`. Keeping `app/index.tsx` alongside it creates a route conflict — both files claim `/`, Expo Router has to pick one, and the result is an undefined-behavior blank screen.
- If `app/index.tsx` is genuinely needed (e.g., you want a conditional redirect based on auth state before the tabs render), point it at a **concrete** sub-route. For example, redirect signed-out users to `/login` and signed-in users to a real tab path like `/explore`:
```tsx
import { Redirect } from 'expo-router';
import { useAuth } from '@/utils/auth/useAuth';

export default function Index() {
  const { auth, isReady } = useAuth();
  if (!isReady) return null;
  return <Redirect href={auth ? '/explore' : '/login'} />;
}
```
- For most apps you do **not** need `app/index.tsx` — just delete it and let `app/(tabs)/index.tsx` be the home.

# Keyboard Avoiding Animated View
This app has a component that allows you to avoid the keyboard when the user is typing.
You should use this component to wrap the parent view of any component that contains a TextInput.

import React, { useRef, useEffect } from 'react';
import { Platform, Keyboard, KeyboardAvoidingView } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const KeyboardAvoidingAnimatedView = (props, ref) => {
  const {
    children,
    behavior = Platform.OS === 'ios' ? 'padding' : 'height',
    keyboardVerticalOffset = 0,
    style,
    contentContainerStyle,
    enabled = true,
    onLayout,
    ...leftoverProps
  } = props;

  const animatedViewRef = useRef(null); // ref to animated view in this polyfill
  const initialHeightRef = useRef(0); // original height of animated view before keyboard appears
  const bottomRef = useRef(0); // current bottom offset value of animated view
  const bottomHeight = useSharedValue(0); // whats going to be added to the bottom when keyboard appears

  useEffect(() => {
    if (!enabled) return;

    const onKeyboardShow = (event) => {
      const { duration, endCoordinates } = event;
      const animatedView = animatedViewRef.current;

      if (!animatedView) return;

      let height = 0;

      // calculate how much the view needs to move up
      const keyboardY = endCoordinates.screenY - keyboardVerticalOffset;
      height = Math.max(animatedView.y + animatedView.height - keyboardY, 0);

      bottomHeight.value = withTiming(height, {
        duration: duration > 10 ? duration : 300,
      });
      bottomRef.current = height;
    };

    const onKeyboardHide = () => {
      bottomHeight.value = withTiming(0, { duration: 300 });
      bottomRef.current = 0;
    };

    Keyboard.addListener('keyboardWillShow', onKeyboardShow);
    Keyboard.addListener('keyboardWillHide', onKeyboardHide);

    return () => {
      Keyboard.removeAllListeners('keyboardWillShow');
      Keyboard.removeAllListeners('keyboardWillHide');
    };
  }, [keyboardVerticalOffset, enabled, bottomHeight]);

  const animatedStyle = useAnimatedStyle(() => {
    if (behavior === 'height') {
      return {
        height: initialHeightRef.current - bottomHeight.value,
        flex: bottomHeight.value > 0 ? 0 : null,
      };
    }
    if (behavior === 'padding') {
      return {
        paddingBottom: bottomHeight.value,
      };
    }
    return {};
  });

  const positionAnimatedStyle = useAnimatedStyle(() => ({
    bottom: bottomHeight.value,
  }));

  const handleLayout = (event) => {
    const layout = event.nativeEvent.layout;
    animatedViewRef.current = layout;

    // initial height before keybaord appears
    if (!initialHeightRef.current) {
      initialHeightRef.current = layout.height;
    }

    if (onLayout) {
      onLayout(event);
    }
  };

  const renderContent = () => {
    if (behavior === 'position') {
      return (
        <Animated.View
          style={[
            contentContainerStyle,
            positionAnimatedStyle,
          ]}
        >
          {children}
        </Animated.View>
      );
    }
    // render children if padding or height
    return children;
  };

  // for web, default to unused keyboard avoiding view
  if (Platform.OS === 'web') {
    return (
      <KeyboardAvoidingView
        behavior={behavior}
        style={style}
        contentContainerStyle={contentContainerStyle}
        {...leftoverProps}
      >
        {children}
      </KeyboardAvoidingView>
    );
  }

  return (
    <Animated.View
      ref={ref}
      style={[style, animatedStyle]}
      onLayout={handleLayout}
      {...leftoverProps}
    >
      {renderContent()}
    </Animated.View>
  );
};

KeyboardAvoidingAnimatedView.displayName = 'KeyboardAvoidingAnimatedView';

export default KeyboardAvoidingAnimatedView;

# Dark Mode
Dark mode is implemented in the web react app via tailwind's `dark:` class prefix.
For the expo app, you should use the `useColorScheme` hook from react-native to detect the user's color scheme preference and apply the appropriate styles.

Unless specified by the user, you should probably only implement dark mode based on the user's system preference, rather than a feature built into their app.

## Choosing dark mode colors
Below is a synthesis of the most common guidance from current design systems (Google Material 3, Apple HIG, Microsoft Fluent 2) and recent design articles. It focuses on what should change in a palette, why, and how to keep brand and accessibility intact.

1. Backgrounds: start with charcoal, not pitch-black
Default to very dark gray (#121212) rather than true black unless specified by the user. It softens contrast, preserves elevation cues, and lets OLED screens show detail without blooming

Quick range
Role	Light mode	Dark mode starter
Base surface	#FFFFFF	#121212
Elevated card	#FFFFFF + 8% black overlay	#1E1E1E
Highest surface	#F5F5F5	#262626

2. Text & icon color: off-white with controlled opacity
Pure white on true black causes “halation”, a glowing edge that hinders legibility. Designers recommend ~87 % white for body text and ~60-70 % for secondary text

3. Brand & accent colors: shift, don’t invert
Vibrant hues appear even louder on dark backgrounds. You typically need to:
Desaturate 5-20 % – keeps saturation comfortable .
Brighten or darken?
If the color is already light (e.g. yellow) darken a little.
If it is deep (e.g. indigo) brighten so it rises off the charcoal background.
Check semantic variants – ensure danger, warning, success colors still meet contrast without feeling neon .

4. Elevation & depth cues
Shadows disappear on dark backgrounds. So:
Use overlay tints: Material adds a translucent white overlay (5-16 %) to raise cards.
Optional subtle glow or inner shadow: many dashboards use a 4-8 px spread with 10-15 % brand hue to separate key panels .

5. Imagery & data visualizations
Add 40-60 % transparent dark scrims behind images that contain bright areas.
For charts, lighten grid lines and use color ramps that stay distinct in both modes.
