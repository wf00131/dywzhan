/**
 * Footer — minimal site foot.
 *
 * Spec: docs/01-frontend-design.md §五 (Footer in 布局组件清单).
 *
 * Server component — no client interactivity. Keeps the footer payload at
 * zero JS so the home page first-load budget stays under spec §3.5's 220KB.
 */
import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-border bg-bg-deep/40 backdrop-blur-glass relative mt-32 border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-10 lg:px-20">
        <div className="space-y-2">
          <p className="font-display text-text-primary text-lg font-bold tracking-wider">
            NEBULA CINEMA
          </p>
          <p className="font-body text-text-muted text-xs">
            A space-themed online cinema. {new Date().getFullYear()} © 在线观影站点
          </p>
        </div>

        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <li>
            <Link href="/" className="text-text-muted hover:text-text-primary transition-colors">
              首页
            </Link>
          </li>
          <li>
            <Link
              href="/list/movie"
              className="text-text-muted hover:text-text-primary transition-colors"
            >
              电影
            </Link>
          </li>
          <li>
            <Link
              href="/list/series"
              className="text-text-muted hover:text-text-primary transition-colors"
            >
              剧集
            </Link>
          </li>
          <li>
            <Link
              href="/login"
              className="text-text-muted hover:text-text-primary transition-colors"
            >
              登录
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  );
}
