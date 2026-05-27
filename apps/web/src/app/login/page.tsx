/**
 * /login — magic-code email sign-in.
 *
 * Spec: docs/03-spec.md §7.1 (Magic Code flow) + §4.3 (UI style guide).
 *
 * Flow:
 *   1. User enters email → POST /api/v1/auth/email/request → display "code sent"
 *   2. User enters 6-digit code → POST /api/v1/auth/email/verify → redirect to ?next
 *
 * Style notes:
 *   - Nebula glassmorphism (per 01-frontend-design §三).
 *   - No particles/parallax — this is a focus surface (spec §4.3).
 *   - Inputs use Share Tech Mono for the OTP feel.
 */
import { Suspense } from 'react';

import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <header className="mb-8 text-center">
          <p className="font-hud text-aurora text-xs uppercase tracking-[0.4em]">
            ▸ ACCESS · MAGIC CODE
          </p>
          <h1 className="font-display text-text-primary mt-3 text-4xl font-bold">登录 Nebula</h1>
          <p className="font-body text-text-muted mt-2 text-sm">
            输入邮箱，我们将发送一次性 6 位验证码
          </p>
        </header>

        <Suspense fallback={<div className="font-hud text-text-muted">loading…</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
