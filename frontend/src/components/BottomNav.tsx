'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Home, Heart, MessageCircle, Users } from 'lucide-react';
import { useUnreadCount } from '@/lib/unreadCount';

export type NavTab = 'home' | 'liked' | 'discover' | 'messages' | 'matches';

function DiscoverIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="2" y="6" width="20" height="3" rx="1.5" />
      <rect x="2" y="11" width="20" height="3" rx="1.5" />
      <rect x="2" y="16" width="20" height="3" rx="1.5" />
    </svg>
  );
}

const TABS: { id: NavTab; label: string; href: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', href: '/home', Icon: Home },
  { id: 'liked', label: 'Liked', href: '/liked-you', Icon: Heart },
  { id: 'discover', label: 'Discover', href: '/discover', Icon: DiscoverIcon },
  { id: 'messages', label: 'Messages', href: '/messages', Icon: MessageCircle },
  { id: 'matches', label: 'Matches', href: '/matches', Icon: Users },
];

interface BottomNavProps {
  active: NavTab;
  isDarkMode: boolean;
  /** Badge on Liked */
  likedYouCount?: number;
  /** In the page's own layout instead of floating over it (the chat screen) */
  inline?: boolean;
  hidden?: boolean;
}

const badge = (count: number) => (count > 9 ? '9+' : String(count));

/** The app's bottom bar: a rounded bubble floating above the bottom edge, with the current tab filled in */
export default function BottomNav({ active, isDarkMode, likedYouCount = 0, inline = false, hidden = false }: BottomNavProps) {
  const router = useRouter();
  // Badge on Messages: shared across screens and kept live (lib/unreadCount.ts)
  const unreadCount = useUnreadCount();
  // Load every tab's page in the background once, so switching tabs doesn't wait on it
  useEffect(() => {
    TABS.forEach(({ href }) => router.prefetch(href));
  }, [router]);
  if (hidden) return null;

  const counts: Partial<Record<NavTab, number>> = { liked: likedYouCount, messages: unreadCount };

  return (
    <nav
      aria-label="Main"
      className={`${inline ? 'shrink-0' : 'fixed inset-x-0 bottom-0'} z-40 px-4 pt-2 pb-[max(0.75rem,var(--safe-bottom))] pointer-events-none`}
    >
      <div
        className={`nav-bubble pointer-events-auto mx-auto max-w-md flex items-center justify-between gap-1 p-1.5 rounded-full backdrop-blur-xl shadow-[0_12px_32px_-10px_rgba(0,0,0,0.35)] ring-1 ${
          isDarkMode ? 'bg-gray-900/90 ring-white/10' : 'bg-white/90 ring-black/5'
        }`}
      >
        {TABS.map(({ id, label, href, Icon }) => {
          const isActive = id === active;
          const count = counts[id] ?? 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => !isActive && router.push(href)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 min-w-0 flex flex-col items-center gap-0.5 py-2 rounded-full transition-colors duration-300 ease-out ${
                isActive
                  ? isDarkMode
                    ? 'bg-white text-gray-900'
                    : 'bg-[#1f2937] text-white'
                  : isDarkMode
                    ? 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                    : 'text-gray-500 hover:text-[#1f2937] hover:bg-black/5'
              }`}
            >
              <span className="relative">
                <Icon className="w-[22px] h-[22px]" />
                {count > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center ring-2 ${
                      id === 'messages' ? 'bg-blue-600 text-white' : 'bg-[#1f2937] text-white'
                    } ${isDarkMode ? 'ring-gray-900' : 'ring-white'}`}
                  >
                    {badge(count)}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-semibold leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
