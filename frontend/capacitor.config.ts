import type { CapacitorConfig } from '@capacitor/cli';

// Set by `npm run build:android:release` (scripts/build-android.js --release)
const isRelease = process.env.CAPACITOR_RELEASE === '1';

const config: CapacitorConfig = {
  appId: 'com.cinephile.app',
  appName: 'Cinephile',
  webDir: 'out',
  server: isRelease
    ? {
        // Release: the app is served from https://localhost and only calls an HTTPS backend
        androidScheme: 'https',
      }
    : {
        // Development: serve from http://localhost so the app can call a plain-HTTP dev backend
        // on your computer without mixed-content blocking
        androidScheme: 'http',
        cleartext: true,
      },
  plugins: {
    SystemBars: {
      // Full screen: the page draws under the status bar and pads itself with the safe-area insets
      // (layout.tsx sets viewport-fit=cover; the hint avoids a layout jump at launch)
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
