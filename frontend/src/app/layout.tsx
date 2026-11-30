import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/contexts/ThemeContext';
import PageTransitions from '@/components/PageTransitions';
import MatchWatcher from '@/components/MatchWatcher';
import SystemBars from '@/components/SystemBars';
import LiveUpdates from '@/components/LiveUpdates';

const inter = Inter({ subsets: ['latin'] });

// Note: Bitcount Grid Single is loaded via Google Fonts link in the HTML head
// The font is configured with CSS variables in globals.css

export const metadata: Metadata = {
  title: 'Cinephile',
  description: 'A dating app for film lovers. Not just for dating, but for finding people who share your taste in films.',
};

// The Android app (built by scripts/build-android.js) renders everything at 90%: at full size the
// screens felt oversized on real phones. Lower APP_SCALE to shrink further, raise it to grow.
const APP_SCALE = 0.9;
const isNativeBuild = process.env.NEXT_PUBLIC_NATIVE_APP === '1';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: isNativeBuild ? APP_SCALE : 1,
  ...(isNativeBuild ? { minimumScale: APP_SCALE, maximumScale: APP_SCALE, userScalable: false } : {}),
  // Draw under the status bar and the phone's camera cutout; pages pad themselves with the safe-area insets
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Kavoon&display=swap" rel="stylesheet" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  const theme = localStorage.getItem('theme');
                  if (theme === 'dark') {
                    document.documentElement.classList.add('dark');
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className={inter.className} suppressHydrationWarning>
        <ThemeProvider>
          {children}
          <PageTransitions />
          <MatchWatcher />
          <SystemBars />
          <LiveUpdates />
        </ThemeProvider>
      </body>
    </html>
  );
}
