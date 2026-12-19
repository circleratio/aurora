import type { CapacitorConfig } from '@capacitor/cli';

// The Android app bundles the smartphone build; see doc/spec.md 5.9.
const config: CapacitorConfig = {
  appId: 'io.github.circleratio.aurora',
  appName: 'オーロラ色シミュレータ',
  webDir: 'dist/mobile',
  android: { backgroundColor: '#0b0e17' },
  plugins: {
    // The page already pads itself with env(safe-area-inset-*) under viewport-fit=cover.
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover', style: 'DARK' },
  },
};

export default config;
