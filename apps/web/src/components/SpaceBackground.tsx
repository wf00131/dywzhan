'use client';

/**
 * SpaceBackground — three-layer parallax starfield.
 *
 * Spec: docs/01-frontend-design.md §一 + §四.1.
 *
 * Layers (back to front):
 *   1. Far static  — CSS radial-gradient dots, no motion at all (SSR-safe)
 *   2. Mid drifting — canvas with N small stars drifting top-down
 *   3. Near cursor-tracking nebula — radial gradient at pointer position
 *
 * Performance:
 *   - Far layer is pure CSS background-image, zero JS.
 *   - Mid canvas runs at requestAnimationFrame; pauses on tab blur.
 *   - Near halo updates on pointermove (passive); skipped on touch / coarse
 *     pointers per design spec ("仅桌面").
 *   - All layers fully disable when `prefers-reduced-motion: reduce` is set
 *     (canvas mounts but skips RAF; near halo never attaches listener).
 *
 * Renders into `z-bg` (=-10) so app content (z-content=10) sits above.
 */
import { useEffect, useRef } from 'react';

const STAR_COUNT = 80;
const STAR_SPEED_MIN = 0.06;
const STAR_SPEED_MAX = 0.22;

interface Star {
  x: number;
  y: number;
  r: number;
  speed: number;
  alpha: number;
}

export function SpaceBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      // Render a single static frame for parity, then bail on the loop.
      const ctxOnce = canvas.getContext('2d');
      if (ctxOnce) {
        const dprOnce = window.devicePixelRatio ?? 1;
        canvas.width = window.innerWidth * dprOnce;
        canvas.height = window.innerHeight * dprOnce;
        ctxOnce.scale(dprOnce, dprOnce);
        const stars = createStars(window.innerWidth, window.innerHeight);
        drawStars(ctxOnce, stars);
      }
      return undefined;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let dpr = window.devicePixelRatio ?? 1;
    let stars: Star[] = [];
    let raf = 0;
    let running = true;

    function resize() {
      if (!canvas || !ctx) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      dpr = window.devicePixelRatio ?? 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      stars = createStars(w, h);
    }

    function tick() {
      if (!ctx || !running) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        s.y += s.speed;
        if (s.y > h) {
          s.y = -1;
          s.x = Math.random() * w;
        }
      }
      drawStars(ctx, stars);
      raf = requestAnimationFrame(tick);
    }

    function onVisibility() {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    }

    resize();
    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const halo = haloRef.current;
    if (!halo) return undefined;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    if (reduced || coarse) return undefined;

    let raf = 0;
    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 3;
    let currentX = targetX;
    let currentY = targetY;

    function onMove(e: PointerEvent) {
      targetX = e.clientX;
      targetY = e.clientY;
    }

    function tick() {
      // Ease toward target — ~12% per frame gives the cinematic "lag".
      currentX += (targetX - currentX) * 0.12;
      currentY += (targetY - currentY) * 0.12;
      if (halo) {
        halo.style.background = `radial-gradient(600px circle at ${currentX}px ${currentY}px, rgba(167,139,250,0.10), transparent 60%)`;
      }
      raf = requestAnimationFrame(tick);
    }

    window.addEventListener('pointermove', onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <div className="z-bg pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      {/* Layer 1: far static dots */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(1px 1px at 25% 30%, rgba(255,255,255,0.18) 1px, transparent 0),' +
            'radial-gradient(1px 1px at 70% 60%, rgba(255,255,255,0.14) 1px, transparent 0),' +
            'radial-gradient(1.5px 1.5px at 40% 80%, rgba(255,255,255,0.12) 1px, transparent 0),' +
            'radial-gradient(1px 1px at 85% 20%, rgba(255,255,255,0.16) 1px, transparent 0)',
          backgroundSize: '320px 320px, 220px 220px, 480px 480px, 280px 280px',
        }}
      />
      {/* Layer 2: mid drifting canvas */}
      <canvas ref={canvasRef} className="absolute inset-0" />
      {/* Layer 3: near cursor halo */}
      <div ref={haloRef} className="absolute inset-0" />
    </div>
  );
}

function createStars(w: number, h: number): Star[] {
  const out: Star[] = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    out.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.4 + Math.random() * 1.1,
      speed: STAR_SPEED_MIN + Math.random() * (STAR_SPEED_MAX - STAR_SPEED_MIN),
      alpha: 0.25 + Math.random() * 0.55,
    });
  }
  return out;
}

function drawStars(ctx: CanvasRenderingContext2D, stars: Star[]): void {
  for (const s of stars) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(248,250,252,${s.alpha})`;
    ctx.fill();
  }
}
