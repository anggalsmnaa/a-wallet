import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tallyo.app',
  appName: 'Tallyo',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
