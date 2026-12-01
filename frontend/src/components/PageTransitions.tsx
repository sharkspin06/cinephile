'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { markHydrated } from '@/lib/pageCache';

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
// Subtle on purpose: a short fade with an 8px rise
const ENTER_MS = 300;
const RISE_PX = 8;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Page changes: the new page's content (its <main>) fades in while rising a few pixels, and the bottom bar
 * stays still. Tapping a bottom-bar tab dims the current content right away, so the switch feels connected.
 * Pages without a <main> (login, sign-up, legal pages) get a plain fade of the whole page.
 * It renders nothing and animates existing elements, so there's no wrapper to break fixed bars or hydration.
 */
export default function PageTransitions() {
  const pathname = usePathname();
  const firstRender = useRef(true);

  useEffect(() => {
    const first = firstRender.current;
    firstRender.current = false;
    // From here on, pages can show straight away on navigation (lib/pageCache.ts)
    markHydrated();
    if (reducedMotion()) return;

    const mains = Array.from(document.querySelectorAll('main'));
    mains.forEach((el) => (el.style.opacity = ''));
    document.body.style.opacity = '';
    document.body.style.transition = '';

    if (first || mains.length === 0) {
      document.body.animate([{ opacity: first ? 0 : 0.6 }, { opacity: 1 }], { duration: 400, easing: EASE_OUT });
      return;
    }
    mains.forEach((el) =>
      el.animate(
        [
          { opacity: 0, transform: `translateY(${RISE_PX}px)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: ENTER_MS, easing: EASE_OUT }
      )
    );
  }, [pathname]);

  // Tapping another tab: dim what's on screen now, so the next page blends in instead of popping
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const onClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest('nav button, nav a');
      if (!target || target.getAttribute('aria-current') === 'page' || reducedMotion()) return;
      const mains = Array.from(document.querySelectorAll('main'));
      const targets: HTMLElement[] = mains.length ? mains : [document.body];
      targets.forEach((el) => {
        el.style.transition = 'opacity 150ms ease-out';
        el.style.opacity = '0.5';
      });
      // If the tap didn't navigate, come back to full opacity
      clearTimeout(timer);
      timer = setTimeout(() => targets.forEach((el) => (el.style.opacity = '')), 600);
    };
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      clearTimeout(timer);
    };
  }, []);

  return null;
}
