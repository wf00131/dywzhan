import { GlassCard } from '@nebula/ui';

/**
 * Nebula Cinema · Home (P1 placeholder)
 *
 * P1 ships only the design tokens + glass card to verify the cross-package
 * pipeline (Tailwind preset → CSS variables → @nebula/ui import) end-to-end.
 *
 * Real home (Hero parallax, Top10 rail, Bento grid, planet category map)
 * lands in P6 — see docs/01-frontend-design.md §四.1 and
 * docs/03-spec.md §3.4.
 */
export default function HomePage() {
  return (
    <main className="relative min-h-screen px-6 py-16 sm:px-10 lg:px-20">
      <div className="mx-auto flex max-w-6xl flex-col gap-12">
        <header className="space-y-4">
          <p className="font-hud text-xs uppercase tracking-[0.4em] text-aurora">
            ▸ P1 SKELETON · BUILD VERIFIED
          </p>
          <h1 className="bg-grad-aurora bg-clip-text font-display text-5xl font-black leading-tight text-transparent sm:text-7xl">
            Nebula Cinema
          </h1>
          <p className="max-w-2xl font-body text-base text-text-muted sm:text-lg">
            空间已就绪。配色 token、字体栈、玻璃态卡片、跨包导入链路全部就位。
            真正的视差星空、横向轨道与命令面板将在 P6 阶段拉起。
          </p>
        </header>

        <section className="grid gap-6 md:grid-cols-3">
          <GlassCard>
            <h2 className="font-heading text-lg text-text-primary">设计基线</h2>
            <p className="mt-2 font-body text-sm text-text-muted">
              OLED 深空底 + 玻璃态 + 极光渐变。tokens 来自{' '}
              <code className="font-hud text-aurora">01-frontend-design.md</code>
              。
            </p>
          </GlassCard>

          <GlassCard>
            <h2 className="font-heading text-lg text-text-primary">混合架构</h2>
            <p className="mt-2 font-body text-sm text-text-muted">
              Vercel 跑前台 / 后台 / BFF。VPS 跑 collector / realtime / scheduler /
              postgres / redis / meilisearch。
            </p>
          </GlassCard>

          <GlassCard>
            <h2 className="font-heading text-lg text-text-primary">下一步 · P2</h2>
            <p className="mt-2 font-body text-sm text-text-muted">
              落地完整 Prisma schema + Repository 抽象，跑 migration，写 seed。
              入口：<code className="font-hud text-aurora">packages/db</code>
              。
            </p>
          </GlassCard>
        </section>

        <footer className="flex items-center gap-3 font-hud text-[11px] uppercase tracking-widest text-text-dim">
          <span className="inline-block h-1 w-1 animate-pulse rounded-full bg-jade" />
          orbit · stable
        </footer>
      </div>
    </main>
  );
}
