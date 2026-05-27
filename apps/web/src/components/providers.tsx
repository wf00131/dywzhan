'use client';

/**
 * Client-only providers tree for the web app.
 *
 * Spec: docs/03-spec.md §3.3.
 *   - React Query: cache BFF reads (lists / detail / sources / episodes)
 *   - next-themes: dark/light/system; defaults to `dark` because the design
 *     is OLED dark-first (docs/01-frontend-design.md §一)
 *
 * NextAuth provides session via JWT cookie reads server-side (`auth()`); we
 * do NOT wrap with `<SessionProvider>` because we don't use the React hook
 * for session state on the client (RSC reads cover all current needs).
 *
 * QueryClient lives in a `useState` initializer so React 18's strict-mode
 * double-render doesn't spawn two instances. Default staleTime=60s matches
 * the spec's ISR/RSC revalidation cadence — there's no point fetching more
 * often than the server cache layer would.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useState, type ReactNode } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            gcTime: 5 * 60 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  );
}
