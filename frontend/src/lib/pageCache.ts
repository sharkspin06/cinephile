import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * Smooth page switches.
 *
 * 1. Remembered data: each tab keeps what it last loaded, so coming back shows it instantly while fresh
 *    data loads quietly in the background (instead of a loading screen every time).
 * 2. Hydration flag: pages wait one render before showing anything, but only the very first page the app
 *    opens needs to (to match the pre-built HTML). After that, pages can show straight away.
 *
 * Lives in memory only: cleared on sign-out (lib/safety.ts) and when the app restarts.
 */
const cache = new Map<string, unknown>();
let hydrated = false;

/** Called once the first page has finished loading (PageTransitions) */
export const markHydrated = () => {
  hydrated = true;
};

/** Initial value for a page's `mounted` flag: true on every page after the first */
export const isHydrated = () => hydrated;

export const isCached = (key: string) => cache.has(key);

export const clearPageCache = () => cache.clear();

/** Like useState, but starts from the value this page had last time, and remembers changes for next time */
export function useCachedState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => (cache.has(key) ? (cache.get(key) as T) : initial));
  useEffect(() => {
    cache.set(key, value);
  }, [key, value]);
  return [value, setValue];
}
