import '@expo/metro-runtime';
import React from 'react';
import { renderRootComponent } from 'expo-router/build/renderRootComponent';

import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import CreateApp from './App';

const CreateAppWithFonts = () => {
  return <CreateApp />;
};
LoadSkiaWeb({
  locateFile: (file: string) => `/${file}`,
})
  .then(async () => {
    renderRootComponent(CreateAppWithFonts);
  })
  .catch(() => {
    renderRootComponent(CreateAppWithFonts);
  });
