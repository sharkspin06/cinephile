import { useEffect, useRef } from 'react';

/**
 * Live updates from the server, passed on to whichever screens are open.
 * - likes:    someone liked you (or a like turned into a match), so "Liked you" lists and badges change
 * - matches:  a match was made or removed, so Matches / Messages lists change
 * - messages: a message arrived, so unread counts change
 * - profile:  your own profile changed elsewhere (e.g. your verification selfie was reviewed)
 */
export type LiveTopic = 'likes' | 'matches' | 'messages' | 'profile';

const EVENT = 'cinephile:live';

export function emitLive(topic: LiveTopic) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<LiveTopic>(EVENT, { detail: topic }));
}

/** Runs `callback` whenever one of `topics` changes. The latest callback is always used, so it can read fresh state. */
export function useLiveUpdates(topics: LiveTopic[], callback: () => void) {
  const latest = useRef(callback);
  latest.current = callback;
  const key = topics.join(',');

  useEffect(() => {
    const wanted = key.split(',');
    const onLive = (e: Event) => {
      if (wanted.includes((e as CustomEvent<LiveTopic>).detail)) latest.current();
    };
    window.addEventListener(EVENT, onLive);
    return () => window.removeEventListener(EVENT, onLive);
  }, [key]);
}
