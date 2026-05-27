'use client';

/**
 * SourceTabs — line / source switcher for /vod/[slug].
 *
 * Spec: docs/01-frontend-design.md §四.2 (<SourceTabs> 多线路切换 + 健康度
 * 指示灯).
 *
 * Two-column behaviour:
 *   - Tab strip: clickable buttons; active state lifts the EpisodeGrid below
 *     to that source's catalog.
 *   - Health dot: green ≥ 80, yellow 50-79, red < 50.
 *
 * State is local to this island — switching sources doesn't change the URL
 * because we don't have a /play/* route yet (P7 owns playback). When P7
 * lands, the EpisodeGrid will swap to <Link>s carrying source + episode ids.
 */
import { useState } from 'react';

import { cn } from '@nebula/ui';

export interface SourceTabsSource {
  id: string;
  collectorName: string;
  qualityTag: string | null;
  health: number;
  episodeCount: number;
}

export interface SourceTabsEpisode {
  id: string;
  index: number;
  title: string | null;
  needParse: boolean;
}

export interface SourceTabsProps {
  sources: SourceTabsSource[];
  /** Episodes keyed by sourceId — full catalog for instant switching. */
  episodesBySource: Record<string, SourceTabsEpisode[]>;
}

export function SourceTabs({ sources, episodesBySource }: SourceTabsProps) {
  const [activeId, setActiveId] = useState<string>(sources[0]?.id ?? '');

  if (sources.length === 0) {
    return (
      <div className="rounded-glass border-border bg-surface-glass backdrop-blur-glass border p-8 text-center">
        <p className="font-hud text-text-muted text-xs uppercase tracking-widest">
          ▸ NO SOURCE · 暂无可播线路
        </p>
        <p className="font-body text-text-dim mt-3 text-sm">采集任务尚未抓到该影片可用线路。</p>
      </div>
    );
  }

  const episodes = episodesBySource[activeId] ?? [];

  return (
    <div className="space-y-6">
      {/* Tab strip */}
      <div
        role="tablist"
        aria-label="选择线路"
        className="border-border flex flex-wrap items-center gap-2 border-b pb-2"
      >
        {sources.map((s) => {
          const active = s.id === activeId;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveId(s.id)}
              className={cn(
                'ease-nebula group flex items-center gap-2 rounded-full px-4 py-1.5 text-xs transition-all duration-200',
                'cursor-pointer',
                active
                  ? 'bg-aurora/15 text-text-primary'
                  : 'text-text-muted hover:text-text-primary hover:bg-white/[0.04]',
              )}
            >
              <HealthDot value={s.health} />
              <span className="font-heading">{s.qualityTag ?? s.collectorName}</span>
              <span className="font-hud text-text-dim text-[10px]">{s.episodeCount} 集</span>
            </button>
          );
        })}
      </div>

      {/* Episode grid */}
      {episodes.length === 0 ? (
        <p className="font-body text-text-muted text-sm">该线路暂无可播集数。</p>
      ) : (
        <ul
          role="tabpanel"
          className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8"
        >
          {episodes.map((ep) => (
            <li key={ep.id}>
              <button
                type="button"
                disabled
                title={ep.needParse ? '需嗅探解析（P7 上线后可用）' : '可直接播放'}
                className={cn(
                  'rounded-glass font-hud w-full border px-2 py-2 text-center text-xs transition-all duration-200',
                  'disabled:cursor-not-allowed',
                  ep.needParse
                    ? 'border-warning-solar/40 bg-surface-glass text-text-dim'
                    : 'border-border bg-surface-glass text-text-muted hover:border-aurora hover:text-text-primary',
                )}
              >
                <span>{ep.title ?? `第 ${ep.index} 集`}</span>
                {ep.needParse && (
                  <span aria-hidden="true" className="text-warning-solar ml-1" title="需要解析">
                    ●
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HealthDot({ value }: { value: number }) {
  const tone = value >= 80 ? 'bg-jade' : value >= 50 ? 'bg-solar' : 'bg-supernova';
  return (
    <span
      aria-label={`健康度 ${value}`}
      className={cn('inline-block h-2 w-2 rounded-full', tone)}
    />
  );
}
