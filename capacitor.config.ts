import type { CapacitorConfig } from '@capacitor/cli';

const SUPRAH_DARK = '#0A0E17';

const config: CapacitorConfig = {
  // Android applicationId stays com.suprah.app. The iOS Xcode project uses
  // com.suprahai.app because com.suprah.app is unavailable on Apple.
  appId: 'com.suprah.app',
  appName: 'Suprah AI',
  webDir: 'dist',
  backgroundColor: SUPRAH_DARK,
  appendUserAgent: 'SuprahiOSApp',
  ios: {
    appendUserAgent: 'SuprahiOSApp',
    backgroundColor: SUPRAH_DARK,
  },
  android: {
    appendUserAgent: 'SuprahAndroidApp',
    backgroundColor: SUPRAH_DARK,
    allowMixedContent: false,
  },
  server: {
    url: 'https://www.suprah-app.com',
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: [
      'www.suprah-app.com',
      'suprah-app.com',
      'space.suprah-app.com',
      'api.suprah-app.com',
    ],
  },
  plugins: {
    PushNotifications: {
      // Capacitor 8.1 maps `alert` to the iOS banner and Notification Center list.
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      launchFadeOutDuration: 200,
      backgroundColor: SUPRAH_DARK,
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: SUPRAH_DARK,
    },
    SystemBars: {
      insetsHandling: 'css',
      style: 'DARK',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
