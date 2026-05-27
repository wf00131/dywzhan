/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@nebula/shared', '@nebula/ui', '@nebula/db'],
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: '**' },
    ],
  },
  experimental: {
    typedRoutes: true,
  },
  webpack: (config) => {
    // Allow ESM-style `.js` extensions in TS source to resolve to `.ts/.tsx`.
    // This keeps internal package imports NodeNext-compatible while letting
    // Next.js bundle them via transpilePackages.
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
    };
    return config;
  },
};

export default nextConfig;
