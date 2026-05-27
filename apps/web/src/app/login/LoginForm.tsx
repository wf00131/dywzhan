'use client';

/**
 * Two-step magic-code form.
 *
 * State machine:
 *   email-input → (POST email/request OK) → code-input → (POST email/verify OK) → redirect
 *                                                    ↘  (verify fail) → stays on code-input + error
 *   email-input → (rate limited) → email-input + retryAfter countdown
 *
 * Network calls are direct fetch — keeping P4 free of @tanstack/react-query
 * until P6 introduces it for catalog pages.
 */
import { GlassCard } from '@nebula/ui';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

type Stage = 'email' | 'code';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = params.get('next') ?? '/';

  const [stage, setStage] = useState<Stage>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryAfter, setRetryAfter] = useState(0);

  // Countdown for rate-limit retry.
  useEffect(() => {
    if (retryAfter <= 0) return undefined;
    const t = setInterval(() => setRetryAfter((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [retryAfter]);

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    if (busy || retryAfter > 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/email/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        retryAfterSec?: number;
        error?: { code: string; meta?: { retryAfterSec?: number } };
      };
      if (res.status === 429) {
        const wait = data.error?.meta?.retryAfterSec ?? 60;
        setRetryAfter(wait);
        setError(`发送过于频繁，请 ${wait}s 后重试`);
        return;
      }
      if (!res.ok) {
        setError(humanError(data.error?.code) ?? '发送验证码失败');
        return;
      }
      setStage('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'network error');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/auth/email/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: { code: string } };
        setError(humanError(data.error?.code) ?? '验证码无效或已过期');
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'network error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard>
      {stage === 'email' ? (
        <form onSubmit={requestCode} className="flex flex-col gap-4">
          <label className="flex flex-col gap-2">
            <span className="font-hud text-text-muted text-[10px] uppercase tracking-widest">
              邮箱
            </span>
            <input
              type="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="font-body text-text-primary placeholder:text-text-dim rounded-glass border-border focus:border-aurora bg-surface-glass border px-4 py-2.5 outline-none transition-colors duration-200"
            />
          </label>

          {error && <p className="font-hud text-supernova text-xs">{error}</p>}

          <button
            type="submit"
            disabled={busy || retryAfter > 0 || !email}
            className="rounded-glass bg-grad-cta font-hud text-text-primary mt-2 cursor-pointer py-2.5 text-xs uppercase tracking-widest transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {retryAfter > 0 ? `${retryAfter}s 后可重试` : busy ? '发送中…' : '发送验证码'}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="flex flex-col gap-4">
          <p className="font-body text-text-muted text-sm">
            验证码已发送至 <span className="font-hud text-aurora">{email}</span>
            ，5 分钟内有效。
          </p>
          <label className="flex flex-col gap-2">
            <span className="font-hud text-text-muted text-[10px] uppercase tracking-widest">
              6 位验证码
            </span>
            <input
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="font-hud text-text-primary placeholder:text-text-dim rounded-glass border-border focus:border-aurora bg-surface-glass border px-4 py-3 text-center text-2xl tracking-[0.4em] outline-none transition-colors duration-200"
            />
          </label>

          {error && <p className="font-hud text-supernova text-xs">{error}</p>}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setStage('email');
                setCode('');
                setError(null);
              }}
              disabled={busy}
              className="rounded-glass border-border bg-surface-glass font-hud text-text-primary hover:border-aurora cursor-pointer border px-4 py-2.5 text-xs uppercase tracking-widest transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              返回
            </button>
            <button
              type="submit"
              disabled={busy || code.length !== 6}
              className="rounded-glass bg-grad-cta font-hud text-text-primary flex-1 cursor-pointer py-2.5 text-xs uppercase tracking-widest transition-opacity duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? '验证中…' : '验证并登录'}
            </button>
          </div>
        </form>
      )}
    </GlassCard>
  );
}

function humanError(code: string | undefined): string | null {
  switch (code) {
    case 'AUTH.INVALID_CODE':
      return '验证码错误或已过期';
    case 'AUTH.CODE_EXPIRED':
      return '验证码已过期，请重新获取';
    case 'AUTH.RATE_LIMITED':
      return '发送过于频繁，请稍后再试';
    case 'AUTH.USER_BANNED':
      return '该账号已被禁用';
    case 'AUTH.USER_DELETED':
      return '该账号已被删除';
    case 'SYSTEM.VALIDATION_FAILED':
      return '邮箱格式不正确';
    default:
      return null;
  }
}
