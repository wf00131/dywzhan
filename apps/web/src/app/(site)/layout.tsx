/**
 * Front-of-site layout — wraps every visitor-facing page.
 *
 * Spec: docs/01-frontend-design.md §一 (three-layer parallax) + §四.1 (top-4
 * floating glass nav) + §五 (Footer); docs/03-spec.md §4.3 forbids parallax
 * inside `/admin/*`, hence this route group.
 *
 * Structure:
 *   - SpaceBackground (z-bg = -10) sits behind everything
 *   - AuroraNav (z-nav = 40) floats above content with backdrop-blur
 *   - children (z-content = 10) push down via pt-24 to clear the nav strip
 *   - Footer pinned at the bottom of the visible flow
 *
 * Server component — no client state needed at this level. SpaceBackground
 * and AuroraNav each opt into 'use client' independently.
 */
import type { ReactNode } from 'react';

import { AuroraNav } from '@/components/AuroraNav';
import { Footer } from '@/components/Footer';
import { SpaceBackground } from '@/components/SpaceBackground';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SpaceBackground />
      <AuroraNav />
      <main className="z-content relative min-h-screen pt-24">{children}</main>
      <Footer />
    </>
  );
}
