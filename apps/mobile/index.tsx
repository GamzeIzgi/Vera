import 'react-native-url-polyfill/auto';
import './src/utils/install-app-fetch';
global.Buffer = require('buffer').Buffer;

import '@expo/metro-runtime';
import { renderRootComponent } from 'expo-router/build/renderRootComponent';
import App from './entrypoint';

renderRootComponent(App);
