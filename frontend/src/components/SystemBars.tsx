'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { Capacitor, SystemBars as NativeSystemBars, SystemBarsStyle } from '@capacitor/core';
import { useTheme } from '@/contexts/ThemeContext';

/** The first solid background colour at or above `el`, as [r, g, b] */
function backgroundOf(el: Element | null): [number, number, number] | null {
  for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
    const match = getComputedStyle(node).backgroundColor.match(/[\d.]+/g);
    if (match && (match.length < 4 || Number(match[3]) > 0.5)) {
      return [Number(match[0]), Number(match[1]), Number(match[2])];
    }
  }
  return null;
}

/**
 * The app draws under the status bar (see globals.css). This paints the strip behind the clock in the colour
 * of whatever the screen shows just below it (a dark sign-up page, a white header, ...), so every screen
 * reaches the top edge and scrolled content never shows under the clock. The clock and battery icons turn
 * light or dark to stay readable. The landing page shows its poster backdrop up to the top edge instead.
 */
export default function SystemBars() {
  const pathname = usePathname();
  const { isDarkMode } = useTheme();
  const strip = useRef<HTMLDivElement>(null);
  const isLanding = pathname === '/';

  useEffect(() => {
    const native = Capacitor.isNativePlatform();
    let lastDark: boolean | null = null;
    let frame = 0;

    const setIcons = (dark: boolean) => {
      if (!native || dark === lastDark) return;
      lastDark = dark;
      // "Dark" style = light icons, for dark backgrounds
      NativeSystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
    };

    const update = () => {
      frame = 0;
      const el = strip.current;
      if (!el) return;
      // Hidden here rather than left out of the HTML, so the server and the browser always render the same thing
      // (only written when it changes: the write itself would wake the observer below)
      const display = isLanding ? 'none' : '';
      if (el.style.display !== display) el.style.display = display;
      if (isLanding) {
        setIcons(true);
        return;
      }
      // The strip ignores taps (pointer-events: none), so this finds what's underneath it, just below the clock
      const below = document.elementFromPoint(window.innerWidth / 2, el.offsetHeight + 2);
      const rgb = backgroundOf(below) ?? backgroundOf(document.body) ?? [255, 255, 255];
      const color = `rgb(${rgb.join(', ')})`;
      // Only write when it changes: the write itself is a change the observer below would react to
      if (el.style.backgroundColor !== color) el.style.backgroundColor = color;
      setIcons(0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] < 140);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    // While scrolling, check a few times a second instead of every frame: each check is a hit test plus
    // style reads, which on Android ate into the frame budget and made scrolling stutter.
    // The timer always fires after the last scroll event too, so the final position is still checked.
    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (scrollTimer === undefined) {
        scrollTimer = setTimeout(() => {
          scrollTimer = undefined;
          schedule();
        }, 120);
      }
    };

    schedule();
    // Pages swap content as they load and as you scroll, so check again whenever the screen changes
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(scrollTimer);
      observer.disconnect();
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', schedule);
    };
  }, [pathname, isDarkMode, isLanding]);

  return (
    <div
      ref={strip}
      aria-hidden
      className="fixed inset-x-0 top-0 z-[45] pointer-events-none"
      style={{ height: 'var(--safe-top)' }}
    />
  );
}
