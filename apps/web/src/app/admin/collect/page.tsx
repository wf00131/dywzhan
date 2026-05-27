/**
 * Admin · /admin/collect — collector overview page.
 *
 * Shows collectors with status badges + queue counters. Per-row \"run now\" /
 * \"run incremental 24h\" buttons trigger via the run API. SSE log stream is
 * wired in the (job detail) page that lands in P9 admin polish; for MVP this
 * page just lists state and lets ops kick off a collection.
 *
 * Spec: docs/05-collector-integration.md §6.
 *
 * NOTE: this page is RBAC-gated in P4. For now it renders for any visitor
 * (Vercel Deployment Protection blocks public preview deploys).
 */
import { collectorRepository } from '@nebula/db';
import { GlassCard } from '@nebula/ui';

import { getCollectQueue } from '@/server/queue';

import { CollectorRow } from './CollectorRow';

export const dynamic = 'force-dynamic';

export default async function CollectAdminPage() {
  const [list, queueCounts] = await Promise.all([
    collectorRepository.list({ pageSize: 100 }),
    getCollectQueue().getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
  ]);

  return (
    <main className="relative min-h-screen px-6 py-12 sm:px-10 lg:px-20">
      <div className="mx-auto flex max-w-6xl flex-col gap-10">
        <header className="space-y-2">
          <p className="font-hud text-aurora text-xs uppercase tracking-[0.4em]">
            ▸ ADMIN · COLLECT CENTER
          </p>
          <h1 className="font-display text-text-primary text-3xl font-bold sm:text-5xl">
            采集中心
          </h1>
          <p className="font-body text-text-muted text-sm">
            管理对接的资源站，触发采集任务，监控队列与健康度。
          </p>
        </header>

        <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <QueueStat label="等待" value={queueCounts.waiting ?? 0} />
          <QueueStat label="运行中" value={queueCounts.active ?? 0} />
          <QueueStat label="延迟" value={queueCounts.delayed ?? 0} />
          <QueueStat label="完成 (近期)" value={queueCounts.completed ?? 0} />
          <QueueStat
            label="失败 (近期)"
            value={queueCounts.failed ?? 0}
            highlight={(queueCounts.failed ?? 0) > 0}
          />
        </section>

        <section className="space-y-3">
          <h2 className="font-heading text-text-primary text-lg">采集站列表</h2>
          {list.items.length === 0 ? (
            <GlassCard>
              <p className="font-body text-text-muted text-sm">
                尚未配置任何采集站。后续将在 P9 后台 UI 中提供新增表单；当前可通过种子或 Prisma
                Studio 录入。
              </p>
            </GlassCard>
          ) : (
            <ul className="flex flex-col gap-3">
              {list.items.map((c) => (
                <CollectorRow
                  key={c.id}
                  collector={{
                    id: c.id,
                    name: c.name,
                    protocol: c.protocol,
                    weight: c.weight,
                    enabled: c.enabled,
                    successRate: c.successRate,
                    totalCount: c.totalCount,
                    lastRunAt: c.lastRunAt ? c.lastRunAt.toISOString() : null,
                    lastError: c.lastError,
                    cooledUntil: c.cooledUntil ? c.cooledUntil.toISOString() : null,
                  }}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

function QueueStat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <GlassCard className={highlight ? 'border-supernova/60' : ''}>
      <p className="font-hud text-text-muted text-[10px] uppercase tracking-widest">{label}</p>
      <p
        className={`font-display mt-1 text-3xl ${highlight ? 'text-supernova' : 'text-text-primary'}`}
      >
        {value}
      </p>
    </GlassCard>
  );
}
