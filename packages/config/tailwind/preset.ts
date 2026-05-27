import type { Config } from 'tailwindcss';

/**
 * Nebula Cinema · Shared Tailwind preset.
 *
 * Tokens come from docs/01-frontend-design.md and MUST stay in sync with
 * `--bg-*`, `--text-*`, `--accent-*`, `--cta-*` CSS variables defined in
 * apps/web/src/app/globals.css.
 *
 * IMPORTANT: This is a Tailwind PRESET (not a full config). Apps extend this
 * via `presets: [require('@nebula/config/tailwind/preset')]` in their own
 * tailwind.config.ts and add their own `content: [...]` glob.
 */
const preset = {
  darkMode: ['class'],
  theme: {
    extend: {
      colors: {
        // Background scale
        'bg-void': 'var(--bg-void)',
        'bg-deep': 'var(--bg-deep)',
        'bg-nebula': 'var(--bg-nebula)',
        'surface-glass': 'var(--surface-glass)',

        // Brand
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--text-primary)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--text-primary)',
        },
        aurora: 'var(--accent-aurora)',
        plasma: 'var(--accent-plasma)',
        supernova: 'var(--cta-supernova)',
        jade: 'var(--success-jade)',
        solar: 'var(--warning-solar)',

        // Text
        'text-primary': 'var(--text-primary)',
        'text-muted': 'var(--text-muted)',
        'text-dim': 'var(--text-dim)',

        // Border / focus
        border: 'var(--border-glow)',
        ring: 'var(--accent-aurora)',
      },
      fontFamily: {
        display: ['var(--font-orbitron)', 'sans-serif'],
        heading: ['var(--font-space-grotesk)', 'sans-serif'],
        body: ['var(--font-exo-2)', 'sans-serif'],
        hud: ['var(--font-share-tech-mono)', 'monospace'],
      },
      backgroundImage: {
        'grad-aurora': 'var(--grad-aurora)',
        'grad-nebula': 'var(--grad-nebula)',
        'grad-cta': 'var(--grad-cta)',
      },
      backdropBlur: {
        glass: '18px',
      },
      borderRadius: {
        glass: '20px',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'aurora-flow': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
      animation: {
        'fade-in': 'fade-in 300ms cubic-bezier(.4,0,.2,1)',
        'aurora-flow': 'aurora-flow 8s ease-in-out infinite',
      },
      transitionTimingFunction: {
        nebula: 'cubic-bezier(.4,0,.2,1)',
      },
      zIndex: {
        bg: '-10',
        content: '10',
        nav: '40',
        modal: '50',
        toast: '60',
      },
    },
  },
  plugins: [],
} satisfies Partial<Config>;

export default preset;
