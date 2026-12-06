// Native modules that came with the app template but are not used by HeyVera.
// Keeping them out of the iOS/Android build avoids ad SDKs and permission
// prompts (location, maps) that App Review would ask about.
module.exports = {
  dependencies: {
    'react-native-google-mobile-ads': { platforms: { ios: null, android: null } },
    'react-native-maps': { platforms: { ios: null, android: null } },
  },
};
