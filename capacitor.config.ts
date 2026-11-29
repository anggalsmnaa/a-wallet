import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.awallet.app',
  appName: 'A-wallet',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
