import { useEffect, useSyncExternalStore } from 'react';
import { API_URL } from './config';

const LIVE_EVENT = 'cinephile:live';

/**
 * The unread-message count behind the Messages badge, shared by every screen. Kept here (not in each
 * page) so the badge doesn't drop to 0 and come back when you switch tabs, and so one live update
 * refreshes it everywhere. Socket events reach it through the 'messages' live topic (see socket.ts).
 */
let count = 0;
let countToken: string | null = null;
const listeners = new Set<() => void>();
let inFlight = false;
let again = false;

function set(next: number) {
  if (next === count) return;
  count = next;
  listeners.forEach((l) => l());
}

export async function refreshUnreadCount() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  if (!token) {
    countToken = null;
    set(0);
    return;
  }
  // Another account signed in on this device: don't show the previous account's count
  if (token !== countToken) {
    countToken = token;
    set(0);
  }
  // One request at a time; anything that arrives meanwhile triggers a single follow-up fetch
  if (inFlight) {
    again = true;
    return;
  }
  inFlight = true;
  try {
    const res = await fetch(`${API_URL}/api/messages/unread/count`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (res.ok && localStorage.getItem('token') === token) {
      const data = await res.json();
      set(Number(data.unreadCount) || 0);
    }
  } catch (error) {
    console.error('Error fetching unread count:', error);
  } finally {
    inFlight = false;
    if (again) {
      again = false;
      refreshUnreadCount();
    }
  }
}

function onLive(e: Event) {
  if ((e as CustomEvent<string>).detail === 'messages') refreshUnreadCount();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener(LIVE_EVENT, onLive);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener(LIVE_EVENT, onLive);
  };
}

/** Live unread-message count; refreshes when the calling component mounts and on every 'messages' update */
export function useUnreadCount() {
  useEffect(() => {
    refreshUnreadCount();
  }, []);
  return useSyncExternalStore(subscribe, () => count, () => 0);
}
