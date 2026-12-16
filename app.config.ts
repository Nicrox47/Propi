import type { ExpoConfig } from 'expo/config';

// Las llaves NO van en el código: se ponen en .env (ver .env.example)
const config: ExpoConfig = {
  name: 'Propi',
  slug: 'propi',
  scheme: 'propi',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'app.propi',
    config: { googleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY },
  },
  android: {
    package: 'app.propi',
    adaptiveIcon: {
      backgroundColor: '#0D1F17',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-web-browser',
    'expo-font',
    ['expo-splash-screen', { backgroundColor: '#0D1F17', image: './assets/splash-icon.png', imageWidth: 160 }],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Propi usa tu ubicación para mostrarte los meseros cercanos y, si eres mesero, para mostrarte en el mapa solo mientras estás en turno dentro de tu restaurante.',
      },
    ],
    ['expo-camera', { cameraPermission: 'Propi usa la cámara para escanear el código QR de tu mesero.' }],
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY,
        iosGoogleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY,
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

export default config;
