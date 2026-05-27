import type { Metadata } from 'next';
import { Exo_2, Orbitron, Share_Tech_Mono, Space_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';

import { Providers } from '@/components/providers';

import './globals.css';

/* Type-system tokens — see docs/01-frontend-design.md §三. */
const orbitron = Orbitron({
  subsets: ['latin'],
  weight: ['500', '700', '900'],
  variable: '--font-orbitron',
  display: 'swap',
});
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-space-grotesk',
  display: 'swap',
});
const exo2 = Exo_2({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-exo-2',
  display: 'swap',
});
const shareTechMono = Share_Tech_Mono({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-share-tech-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Nebula Cinema',
    template: '%s · Nebula Cinema',
  },
  description: 'A space-themed online cinema. Deep dark, glassmorphic, cinematic.',
  metadataBase: new URL(process.env.AUTH_URL ?? 'http://localhost:3000'),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const fontVars = [
    orbitron.variable,
    spaceGrotesk.variable,
    exo2.variable,
    shareTechMono.variable,
  ].join(' ');

  return (
    <html lang="zh-CN" className={fontVars} suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
