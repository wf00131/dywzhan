'use client';

/**
 * AuroraNav — floating glass navigation bar.
 *
 * Spec: docs/01-frontend-design.md §四.1 (top-4 mx-auto + 极光顶光) + §五
 *  布局组件清单.
 *
 * Layout: pill-shaped glass strip, fixed at top-4, max-w-6xl auto-centered.
 * The "aurora top-light" is a 1px gradient line above the pill that mirrors
 * the conic-gradient prescribed in the design spec.
 *
 * Active link is detected via `usePathname()`; routes prefix-match (e.g.
 * `/list/movie` highlights "分类").
 *
 * The `scrolled` state adds an extra subtle backdrop tint after 24px scroll
 * so the nav stays legible over light hero footage.
 */
import { Compass, LogIn, Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { cn } from '@nebula/ui';

const NAV_ITEMS: Array<{ href: '/' | '/list/movie' | '/list/series' | '/search'; label: string }> =
  [
    { href: '/', label: '首页' },
    { href: '/list/movie', label: '电影' },
    { href: '/list/series', label: '剧集' },
  ];

export function AuroraNav() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 24);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className="z-nav fixed inset-x-0 top-4 flex justify-center px-4">
      <nav
        aria-label="主导航"
        className={cn(
          'border-border relative flex h-14 w-full max-w-6xl items-center gap-2 rounded-full border px-4',
          'backdrop-blur-glass ease-nebula transition-all duration-300',
          scrolled
            ? 'bg-bg-deep/70 shadow-[0_8px_32px_-12px_rgba(167,139,250,0.4)]'
            : 'bg-bg-deep/40',
        )}
      >
        {/* Aurora top-light: 1px conic gradient stripe above the pill */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-px left-1/2 h-px w-3/4 -translate-x-1/2"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(167,139,250,0.7) 30%, rgba(34,211,238,0.7) 70%, transparent 100%)',
          }}
        />

        {/* Brand */}
        <Link
          href="/"
          className="font-display text-text-primary mr-3 flex items-center gap-2 text-sm font-bold tracking-wider"
        >
          <Compass className="text-aurora h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">NEBULA</span>
        </Link>

        {/* Primary links */}
        <ul className="flex flex-1 items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={cn(
                    'font-heading rounded-full px-4 py-1.5 text-sm transition-colors duration-200',
                    active
                      ? 'bg-aurora/15 text-text-primary'
                      : 'text-text-muted hover:text-text-primary hover:bg-white/[0.04]',
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Right cluster — search + auth */}
        <div className="flex items-center gap-2">
          <Link
            href="/search"
            aria-label="搜索"
            className={cn(
              'rounded-full p-2 transition-colors duration-200',
              pathname.startsWith('/search')
                ? 'bg-aurora/15 text-text-primary'
                : 'text-text-muted hover:text-text-primary hover:bg-white/[0.04]',
            )}
          >
            <Search className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="font-hud border-border text-text-muted hover:border-aurora hover:text-text-primary inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[10px] uppercase tracking-widest transition-colors duration-200"
          >
            <LogIn className="h-3 w-3" />
            登录
          </Link>
        </div>
      </nav>
    </header>
  );
}
