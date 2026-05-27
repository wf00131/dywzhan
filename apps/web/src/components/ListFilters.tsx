'use client';

/**
 * ListFilters — sticky filter row for /list/[type].
 *
 * Spec: docs/03-spec.md §3.4 (列表页交互) + docs/01-frontend-design.md
 * §四.4 (类型/地区/年份/排序 chips, sticky).
 *
 * Filter state lives in the URL (?region=&year=&sort=). Click a chip → push
 * a new query, Next.js soft-navigates, the parent server component re-renders
 * with fresh data. No client cache, no useState — URL is the source of truth.
 *
 * Why this is a client component despite zero local state: we need the
 * router push + pathname access. Filter buttons themselves are dumb.
 */
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

import { FilterChip, cn } from '@nebula/ui';

export type SortOption = 'createdAt' | 'hot' | 'rating' | 'releaseDate' | 'updatedAt';

export interface ListFiltersProps {
  /** Year buckets to expose. Newest first. */
  years: number[];
  /** Region labels (e.g. 中国大陆 / 美国 / 日本). */
  regions: string[];
  /** Current selection — derived from server-parsed search params. */
  current: {
    region?: string | undefined;
    year?: number | undefined;
    sort: SortOption;
  };
}

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'createdAt', label: '最新' },
  { value: 'hot', label: '热度' },
  { value: 'rating', label: '评分' },
  { value: 'releaseDate', label: '上映年份' },
];

export function ListFilters({ years, regions, current }: ListFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const update = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === '') next.delete(key);
        else next.set(key, value);
      }
      // Reset page when filters change — stale page numbers stop matching.
      if ('page' in patch === false) next.delete('page');
      const qs = next.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname);
    },
    [router, pathname, params],
  );

  return (
    <div
      className={cn(
        'sticky top-20 z-20 -mx-6 mb-8 space-y-3 px-6 py-4',
        'border-border bg-bg-deep/70 backdrop-blur-glass border-b',
      )}
    >
      <Row label="地区">
        <FilterChip active={!current.region} onClick={() => update({ region: undefined })}>
          全部
        </FilterChip>
        {regions.map((r) => (
          <FilterChip key={r} active={current.region === r} onClick={() => update({ region: r })}>
            {r}
          </FilterChip>
        ))}
      </Row>

      <Row label="年份">
        <FilterChip active={current.year === undefined} onClick={() => update({ year: undefined })}>
          全部
        </FilterChip>
        {years.map((y) => (
          <FilterChip
            key={y}
            active={current.year === y}
            onClick={() => update({ year: String(y) })}
          >
            {y}
          </FilterChip>
        ))}
      </Row>

      <Row label="排序">
        {SORT_OPTIONS.map((s) => (
          <FilterChip
            key={s.value}
            active={current.sort === s.value}
            onClick={() => update({ sort: s.value === 'createdAt' ? undefined : s.value })}
          >
            {s.label}
          </FilterChip>
        ))}
      </Row>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-hud text-text-dim mr-2 w-12 shrink-0 text-[10px] uppercase tracking-widest">
        {label}
      </span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
