'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { API_URL } from '@/lib/config';
import MatchModal from '@/components/MatchModal';
import { getMyUserId, getSeenMatches, markMatchCelebrated, markMatchesSeen } from '@/lib/seenMatches';
import { useLiveUpdates } from '@/lib/liveEvents';

interface PendingMatch {
  userId: string;
  name: string;
  image: string;
}

// Pages where nobody is signed in yet
const SIGNED_OUT_PAGES = ['/', '/login', '/register', '/terms', '/privacy'];

const photoUrl = (path?: string) =>
  !path
    ? '/images/no-photo.svg'
    : path.startsWith('http')
      ? path
      : `${API_URL}${path}`;

/**
 * Shows "It's a match!" for matches made by the other person, e.g. you liked
 * someone first and they liked you back later. Checks when the app opens, on
 * page changes, when you come back to the tab, and the moment a match happens.
 */
export default function MatchWatcher() {
  const pathname = usePathname();
  const router = useRouter();
  const [queue, setQueue] = useState<PendingMatch[]>([]);
  const [myPhoto, setMyPhoto] = useState<string | null>(null);
  const checking = useRef(false);

  const check = useCallback(async () => {
    const path = (pathname || '/').replace(/\/$/, '') || '/';
    if (SIGNED_OUT_PAGES.includes(path) || checking.current) return;
    const token = localStorage.getItem('token');
    const myUserId = getMyUserId();
    if (!token || !myUserId) return;

    checking.current = true;
    try {
      const res = await fetch(`${API_URL}/api/matches`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return;
      const matches: any[] = await res.json();
      const seen = getSeenMatches(myUserId) || [];

      // The server remembers which matches this account has celebrated (on any device, across logouts);
      // the local list only covers the moment between showing one and the server hearing about it
      const fresh = matches.filter((m) => m?.user?.id && m.celebrated === false && !seen.includes(m.user.id));
      if (fresh.length === 0) return;

      // Oldest first
      fresh.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      setQueue((current) => {
        const queued = new Set(current.map((q) => q.userId));
        const additions = fresh
          .filter((m) => !queued.has(m.user.id))
          .map((m) => ({ userId: m.user.id, name: m.user.profile?.name || 'Someone', image: photoUrl(m.user.profile?.photos?.[0]) }));
        return additions.length ? [...current, ...additions] : current;
      });

      if (!myPhoto) {
        const me = await fetch(`${API_URL}/api/profile`, { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (me?.photos?.[0]) setMyPhoto(photoUrl(me.photos[0]));
      }
    } catch {
      // Offline or server down: try again next time
    } finally {
      checking.current = false;
    }
  }, [pathname, myPhoto]);

  useEffect(() => {
    check();
  }, [check]);

  // Someone liked you back just now: show "It's a match!" straight away
  useLiveUpdates(['matches'], () => check());

  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [check]);

  const current = queue[0];

  // Mark it seen as soon as it's on screen, so it never shows twice
  useEffect(() => {
    const myUserId = getMyUserId();
    if (!current || !myUserId) return;
    markMatchesSeen(myUserId, [current.userId]);
    markMatchCelebrated(current.userId);
  }, [current]);

  const next = () => setQueue((q) => q.slice(1));

  return (
    <MatchModal
      open={Boolean(current)}
      myImage={myPhoto}
      them={current || null}
      onClose={next}
      onMessage={() => {
        if (current) router.push(`/messages/chat?userId=${current.userId}`);
        next();
      }}
    />
  );
}
