'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { socketClient } from '@/lib/socket';
import { emitLive } from '@/lib/liveEvents';
import { registerPush } from '@/lib/push';

// Pages where nobody is signed in yet
const SIGNED_OUT_PAGES = ['/', '/login', '/register', '/forgot-password', '/terms', '/privacy'];

/**
 * Keeps the live connection open on every screen while you're signed in, so likes, matches and messages
 * arrive the moment they happen (not only on the Messages screens). Also opens the right screen when you
 * tap one of the app's notifications.
 */
export default function LiveUpdates() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const path = (pathname || '/').replace(/\/$/, '') || '/';
    if (SIGNED_OUT_PAGES.includes(path)) return;
    const token = localStorage.getItem('token');
    if (!token) return;
    socketClient.connect(token);
    // Phone notifications while the app is closed (Firebase); asks for permission the first time
    registerPush((url) => router.push(url));
  }, [pathname, router]);

  // Back in the app after a while: catch up on anything the connection missed
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      emitLive('likes');
      emitLive('matches');
      emitLive('messages');
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      const url = notification.extra?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url);
    });
    return () => {
      listener.then((l) => l.remove()).catch(() => {});
    };
  }, [router]);

  return null;
}
