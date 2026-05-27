'use client';

/**
 * Single collector row — status header + 3 quick-action buttons.
 *
 * Optimistic UI: clicking a button disables the row's actions until the
 * server returns a `jobId`. The job-detail / SSE log page lands later — for
 * MVP we just show a toast-style success/failure inline.
 */
import { GlassCard } from '@nebula/ui';
import { useState } from 'react';

interface CollectorRowProps {
  collector: {
    id: string;
    name: string;
    protocol: string;
    weight: number;
    enabled: boolean;
    successRate: number;
    totalCount: number;
    lastRunAt: string | null;
    lastError: string | null;
    cooledUntil: string | null;
  };
}

type Status = 'healthy' | 'unhealthy' | 'cooled' | 'disabled';

function deriveStatus(c: CollectorRowProps['collector']): Status {
  if (!c.enabled) return 'disabled';
  if (c.cooledUntil && new Date(c.cooledUntil) > new Date()) return 'cooled';
  if (c.successRate < 0.9) return 'unhealthy';
  return 'healthy';
}

const STATUS_DOT: Record<Status, string> = {
  healthy: 'bg-jade',
  unhealthy: 'bg-solar',
  cooled: 'bg-supernova',
  disabled: 'bg-text-dim',
};

const STATUS_LABEL: Record<Status, string> = {
  healthy: '正常',
  unhealthy: '异常',
  cooled: '冷却中',
  disabled: '已禁用',
};

export function CollectorRow({ collector }: CollectorRowProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const status = deriveStatus(collector);

  async function trigger(type: 'FULL' | 'INCREMENTAL_HOUR', hours?: number) {
    if (busy || !collector.enabled) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/collectors/${collector.id}/run`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type, ...(hours !== undefined && { hours }) }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: json?.error?.code ?? `HTTP ${res.status}` });
      } else {
        setFeedback({ kind: 'ok', text: `任务已入队 · ${json.jobId.slice(0, 8)}` });
      }
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li>
      <GlassCard>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className={`inline-block h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
              <span className="font-heading text-text-primary text-lg">{collector.name}</span>
              <span className="font-hud text-text-muted text-[10px] uppercase tracking-widest">
                {STATUS_LABEL[status]}
              </span>
            </div>
            <p className="font-body text-text-muted text-xs">
              {collector.protocol} · 权重 {collector.weight} · successRate{' '}
              {collector.successRate.toFixed(2)} · 累计 {collector.totalCount}
            </p>
            {collector.lastRunAt && (
              <p className="font-hud text-text-dim text-[10px]">
                最近：{new Date(collector.lastRunAt).toLocaleString()}
              </p>
            )}
            {collector.lastError && (
              <p className="font-body text-supernova text-xs">最近错误：{collector.lastError}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              disabled={busy || !collector.enabled || status === 'cooled'}
              onClick={() => trigger('INCREMENTAL_HOUR', 1)}
            >
              1h 增量
            </ActionButton>
            <ActionButton
              disabled={busy || !collector.enabled || status === 'cooled'}
              onClick={() => trigger('INCREMENTAL_HOUR', 24)}
            >
              24h 增量
            </ActionButton>
            <ActionButton
              variant="primary"
              disabled={busy || !collector.enabled || status === 'cooled'}
              onClick={() => trigger('FULL')}
            >
              全采
            </ActionButton>
          </div>
        </div>

        {feedback && (
          <p
            className={`font-hud mt-3 text-xs ${
              feedback.kind === 'ok' ? 'text-jade' : 'text-supernova'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </GlassCard>
    </li>
  );
}

function ActionButton(props: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'default' | 'primary';
}) {
  const base =
    'cursor-pointer font-hud text-xs uppercase tracking-widest rounded-glass border px-3 py-1.5 transition-colors duration-200';
  const variant =
    props.variant === 'primary'
      ? 'bg-grad-cta border-transparent text-text-primary hover:opacity-90'
      : 'border-border bg-surface-glass text-text-primary hover:border-aurora';
  const disabled = 'opacity-40 cursor-not-allowed hover:border-border';
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      className={`${base} ${variant} ${props.disabled ? disabled : ''}`}
    >
      {props.children}
    </button>
  );
}
