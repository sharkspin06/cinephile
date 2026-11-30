import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { API_URL } from './config';

/**
 * Firebase push notifications for the Android app: likes, matches and messages reach the phone even when
 * the app is closed. Needs android/app/google-services.json from your Firebase project (see README);
 * without it, registering fails quietly and the app works as before.
 */
const STORAGE_KEY = 'pushToken';
let listening = false;
// Registered for this sign-in already (LiveUpdates calls registerPush on every screen change)
let registeredFor: string | null = null;

const authHeaders = (token: string) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` });

/** Call when signed in. Asks for notification permission once, then tells the server this phone's push address. */
export async function registerPush(onOpen: (url: string) => void) {
  // Set by scripts/build-android.js only when android/app/google-services.json exists
  if (!Capacitor.isNativePlatform() || process.env.NEXT_PUBLIC_PUSH_ENABLED !== '1') return;
  const authToken = localStorage.getItem('token');
  if (!authToken || registeredFor === authToken) return;
  registeredFor = authToken;

  try {
    if (!listening) {
      listening = true;

      await PushNotifications.addListener('registration', async ({ value }) => {
        const current = localStorage.getItem('token');
        if (!current) return;
        localStorage.setItem(STORAGE_KEY, value);
        await fetch(`${API_URL}/api/push/token`, {
          method: 'POST',
          headers: authHeaders(current),
          body: JSON.stringify({ token: value, platform: Capacitor.getPlatform() }),
        }).catch(() => {});
      });

      await PushNotifications.addListener('registrationError', (error) => {
        console.warn('Push registration failed (is google-services.json in android/app?):', error);
      });

      // Tapping a notification opens the screen it's about
      await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        const url = notification.data?.url;
        if (typeof url === 'string' && url.startsWith('/')) onOpen(url);
      });

      // Heads-up notifications on Android 8+ (the server sends to this channel)
      await PushNotifications.createChannel({
        id: 'default',
        name: 'Likes, matches and messages',
        importance: 4,
        visibility: 1,
      }).catch(() => {});
    }

    let { receive } = await PushNotifications.checkPermissions();
    if (receive === 'prompt' || receive === 'prompt-with-rationale') {
      ({ receive } = await PushNotifications.requestPermissions());
    }
    if (receive !== 'granted') return;

    await PushNotifications.register();
  } catch (error) {
    console.warn('Push notifications unavailable:', error);
  }
}

/** Call before signing out (while the sign-in token still exists): this phone stops getting that person's notifications */
export function unregisterPush() {
  const pushToken = localStorage.getItem(STORAGE_KEY);
  const authToken = localStorage.getItem('token');
  localStorage.removeItem(STORAGE_KEY);
  registeredFor = null;
  if (!pushToken || !authToken) return;
  fetch(`${API_URL}/api/push/token`, {
    method: 'DELETE',
    headers: authHeaders(authToken),
    body: JSON.stringify({ token: pushToken }),
    keepalive: true,
  }).catch(() => {});
}
