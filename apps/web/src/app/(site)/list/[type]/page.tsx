/**
 * /list/[type] — typed catalog grid.
 *
 * Spec: docs/03-spec.md §3.2 + §3.4; docs/01-frontend-design.md §四.4.
 *
 * Route segment `type` is one of the VodType enums lowercased:
 *   /list/movie  /list/series  /list/anime  /list/variety  /list/doc  /list/short
 *
 * Server component. Query params drive filters (?region&year&sort&page);
 * ListFilters is the only client island on the page.
 *
 * Cache strategy: revalidate=600 matches spec §3.2 — list rows churn slower
 * than the 1h collect cron.
 */
import { vodRepository } from '@nebula/db';
import type { VodTypeLiteral } from '@nebula/shared/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ListFilters, type SortOption } from '@/components/ListFilters';
import { MovieCard } from '@/components/MovieCard';
import { Pagination } from '@/components/Pagination';

export const revalidate = 600;

const TYPE_MAP: Record<string, { type: VodTypeLiteral; label: string }> = {
  movie: { type: 'MOVIE', label: '电影' },
  series: { type: 'SERIES', label: '剧集' },
  anime: { type: 'ANIME', label: '动漫' },
  variety: { type: 'VARIETY', label: '综艺' },
  doc: { type: 'DOC', label: '纪录片' },
  short: { type: 'SHORT', label: '短片' },
};

const PAGE_SIZE = 24;
const VALID_SORTS: SortOption[] = ['createdAt', 'hot', 'rating', 'releaseDate', 'updatedAt'];

interface PageProps {
  params: { type: string };
  searchParams: Record<string, string | string[] | undefined>;
}

export function generateStaticParams() {
  return Object.keys(TYPE_MAP).map((type) => ({ type }));
}

export function generateMetadata({ params }: PageProps): Metadata {
  const entry = TYPE_MAP[params.type];
  if (!entry) return { title: '未找到' };
  return {
    title: `${entry.label} · 全部`,
    description: `Nebula Cinema · ${entry.label}分类全部影视，可按地区、年份、排序筛选。`,
  };
}

export default async function ListPage({ params, searchParams }: PageProps) {
  const entry = TYPE_MAP[params.type];
  if (!entry) notFound();

  const region = pickString(searchParams.region);
  const year = pickInt(searchParams.year);
  const sort = pickSort(searchParams.sort);
  const page = Math.max(1, pickInt(searchParams.page) ?? 1);

  const result = await vodRepository.list({
    type: entry.type,
    publishedOnly: true,
    page,
    pageSize: PAGE_SIZE,
    sortBy: sort,
    sortDir: 'desc',
    ...(region && { region }),
    ...(year !== undefined && { year }),
  });

  const pageCount = Math.max(1, Math.ceil(result.total / PAGE_SIZE));

  // Filter chip pools: derived once at module-build cadence — region/year sets
  // change slowly; precomputing keeps the page server-render-only.
  const years = buildYearBuckets();
  const regions = ['中国大陆', '中国香港', '中国台湾', '美国', '英国', '日本', '韩国', '法国'];

  return (
    <div className="mx-auto max-w-6xl px-6 pb-16 pt-8 sm:px-10 lg:px-20">
      <header className="mb-2 space-y-1">
        <p className="font-hud text-aurora text-[10px] uppercase tracking-[0.4em]">
          ▸ CATALOG · {entry.label.toUpperCase()}
        </p>
        <h1 className="font-display text-text-primary text-4xl font-bold sm:text-5xl">
          {entry.label}
        </h1>
        <p className="font-body text-text-muted text-sm">
          共 <span className="font-hud text-aurora">{result.total}</span> 部 · 第 {page} /{' '}
          {pageCount} 页
        </p>
      </header>

      <ListFilters
        years={years}
        regions={regions}
        current={{
          region,
          ...(year !== undefined && { year }),
          sort,
        }}
      />

      {result.items.length === 0 ? (
        <div className="rounded-glass border-border bg-surface-glass backdrop-blur-glass border p-12 text-center">
          <p className="font-hud text-text-muted text-xs uppercase tracking-widest">
            ▸ NO RESULT · 暂无符合条件的影视
          </p>
          <p className="font-body text-text-dim mt-3 text-sm">尝试更换或清除筛选条件。</p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {result.items.map((v) => (
            <li key={v.id}>
              <MovieCard
                data={{
                  slug: v.slug,
                  title: v.title,
                  titleAlt: v.titleAlt,
                  poster: v.poster,
                  year: v.year,
                  region: v.region,
                  rating: v.rating,
                }}
              />
            </li>
          ))}
        </ul>
      )}

      <Pagination
        page={page}
        pageCount={pageCount}
        pathname={`/list/${params.type}`}
        searchParams={searchParams}
      />
    </div>
  );
}

function pickString(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v && v.length > 0 ? v : undefined;
}

function pickInt(v: string | string[] | undefined): number | undefined {
  const s = pickString(v);
  if (s === undefined) return undefined;
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) ? n : undefined;
}

function pickSort(v: string | string[] | undefined): SortOption {
  const s = pickString(v);
  if (s && (VALID_SORTS as string[]).includes(s)) return s as SortOption;
  return 'createdAt';
}

function buildYearBuckets(): number[] {
  // Year chips: current year back 8 + a "older" bucket can be added later.
  const now = new Date().getUTCFullYear();
  const out: number[] = [];
  for (let y = now; y >= now - 8; y--) out.push(y);
  return out;
}
