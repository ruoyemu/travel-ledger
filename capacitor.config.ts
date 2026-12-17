import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.travelledger.app',
  appName: '旅费账簿',
  webDir: 'web/dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#f3efe7',
    allowMixedContent: false,
  },
};

export default config;
