/**
 * P5.7 onboarding script — register a single Collector row.
 *
 * Spec: docs/05-collector-integration.md §5 (collector lifecycle).
 *
 * Usage (from repo root):
 *   pnpm --filter @nebula/scheduler onboard-collector \
 *     --id hongniu-hnm3u8 \
 *     --name "红牛资源 (hnm3u8 直链)" \
 *     --url https://www.hongniuzy2.com/api.php/provide/vod/from/hnm3u8/ \
 *     --weight 80
 *
 * Optional flags:
 *   --enabled true|false   (default: true)
 *   --proxy NONE|HTTP|VPS  (default: NONE)
 *   --referer <url>
 *   --user-agent <ua>
 *   --rate-limit <reqs/s>  (default: 5)
 *   --timeout-ms <ms>      (default: 10000)
 *
 * Idempotent: if a row with the given --id exists, fields are updated; the
 * row is upserted so re-running is safe.
 */
import { prisma } from '@nebula/db';

interface Args {
  id: string;
  name: string;
  url: string;
  weight: number;
  enabled: boolean;
  proxy: 'NONE' | 'HTTP' | 'VPS';
  referer?: string;
  userAgent?: string;
  rateLimit: number;
  timeoutMs: number;
}

function parseArgs(): Args {
  const argv = process.argv.slice(2);
  const get = (key: string): string | undefined => {
    const idx = argv.indexOf(`--${key}`);
    if (idx === -1) return undefined;
    return argv[idx + 1];
  };

  const id = get('id');
  const name = get('name');
  const url = get('url');
  if (!id || !name || !url) {
    // eslint-disable-next-line no-console
    console.error('usage: onboard-collector --id X --name "..." --url https://...');
    process.exit(2);
  }

  const out: Args = {
    id,
    name,
    url,
    weight: Number(get('weight') ?? '50'),
    enabled: get('enabled') !== 'false',
    proxy: (get('proxy') ?? 'NONE') as Args['proxy'],
    rateLimit: Number(get('rate-limit') ?? '5'),
    timeoutMs: Number(get('timeout-ms') ?? '10000'),
  };
  const ref = get('referer');
  if (ref) out.referer = ref;
  const ua = get('user-agent');
  if (ua) out.userAgent = ua;
  return out;
}

async function main(): Promise<void> {
  const args = parseArgs();

  const row = await prisma.collector.upsert({
    where: { id: args.id },
    create: {
      id: args.id,
      name: args.name,
      apiUrl: args.url,
      protocol: 'V10_JSON',
      weight: args.weight,
      enabled: args.enabled,
      proxyMode: args.proxy,
      rateLimit: args.rateLimit,
      timeoutMs: args.timeoutMs,
      ...(args.referer && { referer: args.referer }),
      ...(args.userAgent && { userAgent: args.userAgent }),
    },
    update: {
      name: args.name,
      apiUrl: args.url,
      weight: args.weight,
      enabled: args.enabled,
      proxyMode: args.proxy,
      rateLimit: args.rateLimit,
      timeoutMs: args.timeoutMs,
      referer: args.referer ?? null,
      userAgent: args.userAgent ?? null,
    },
  });

  // eslint-disable-next-line no-console
  console.log('upserted collector:');
  // eslint-disable-next-line no-console
  console.log({
    id: row.id,
    name: row.name,
    apiUrl: row.apiUrl,
    protocol: row.protocol,
    weight: row.weight,
    enabled: row.enabled,
    proxyMode: row.proxyMode,
    rateLimit: row.rateLimit,
    timeoutMs: row.timeoutMs,
    successRate: row.successRate,
    totalCount: row.totalCount,
  });
}

main()
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('fatal', err);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
