/**
 * Pagination — server-rendered pagination shell.
 *
 * Used by /list/[type]. Renders prev / page-numbers / next as <Link> so
 * search engines can crawl deeper into the catalog (sitemap covers this too
 * but explicit links help canonical resolution).
 *
 * Honors search-param preservation: clicking page 3 keeps existing filters.
 *
 * Server component on purpose — no client logic needed for plain navigation.
 */
import Link from 'next/link';

import { cn } from '@nebula/ui';

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  /** Total page count derived from server-side `Math.ceil(total / pageSize)`. */
  pageCount: number;
  /** Pathname WITHOUT query (the page wires the current params into href). */
  pathname: string;
  /** Search params to preserve across pagination clicks. */
  searchParams: Record<string, string | string[] | undefined>;
}

export function Pagination({ page, pageCount, pathname, searchParams }: PaginationProps) {
  if (pageCount <= 1) return null;

  // Window of 5 around current page, clamped to [1, pageCount].
  const windowSize = 5;
  let start = Math.max(1, page - Math.floor(windowSize / 2));
  const end = Math.min(pageCount, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  const pages: number[] = [];
  for (let i = start; i <= end; i++) pages.push(i);

  function hrefFor(target: number): string {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) {
      if (k === 'page') continue;
      if (Array.isArray(v)) v.forEach((s) => params.append(k, s));
      else if (v !== undefined) params.set(k, v);
    }
    if (target > 1) params.set('page', String(target));
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  return (
    <nav aria-label="分页" className="mt-10 flex flex-wrap items-center justify-center gap-2">
      {page > 1 && (
        <Link
          href={hrefFor(page - 1)}
          className="border-border bg-surface-glass text-text-muted backdrop-blur-glass hover:border-aurora hover:text-text-primary rounded-full border px-4 py-1.5 text-xs transition-colors"
        >
          上一页
        </Link>
      )}

      {start > 1 && (
        <>
          <PageLink target={1} active={false} href={hrefFor(1)} />
          {start > 2 && <span className="text-text-dim px-2">…</span>}
        </>
      )}

      {pages.map((p) => (
        <PageLink key={p} target={p} active={p === page} href={hrefFor(p)} />
      ))}

      {end < pageCount && (
        <>
          {end < pageCount - 1 && <span className="text-text-dim px-2">…</span>}
          <PageLink target={pageCount} active={false} href={hrefFor(pageCount)} />
        </>
      )}

      {page < pageCount && (
        <Link
          href={hrefFor(page + 1)}
          className="border-border bg-surface-glass text-text-muted backdrop-blur-glass hover:border-aurora hover:text-text-primary rounded-full border px-4 py-1.5 text-xs transition-colors"
        >
          下一页
        </Link>
      )}
    </nav>
  );
}

function PageLink({ target, active, href }: { target: number; active: boolean; href: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'font-hud rounded-full px-3 py-1.5 text-xs transition-colors',
        active
          ? 'bg-aurora/90 text-bg-void'
          : 'border-border bg-surface-glass text-text-muted backdrop-blur-glass hover:border-aurora hover:text-text-primary border',
      )}
    >
      {target}
    </Link>
  );
}
