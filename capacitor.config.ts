import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.suprah.app',
  appName: 'Suprah AI',
  webDir: 'dist',
  appendUserAgent: 'SuprahiOSApp',
  ios: {
    appendUserAgent: 'SuprahiOSApp',
  },
  server: {
    url: 'https://www.suprah-app.com',
    cleartext: false,
  },
  plugins: {
    PushNotifications: {
      // Capacitor 8.1 maps `alert` to the iOS banner and Notification Center list.
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;