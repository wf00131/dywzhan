/**
 * P5.7 dry-run probe for V10 collector onboarding.
 *
 * Usage (from repo root):
 *   pnpm --filter @nebula/adapters probe https://www.hongniuzy2.com/api.php/provide/vod/
 *   pnpm --filter @nebula/adapters probe URL_1 URL_2 ...
 *
 * What it does (in order, never writes to the database):
 *   1. healthCheck → reports HTTP latency + V10 protocol code
 *   2. fetchCategories → first 10 source-side categories
 *   3. fetchList(page 1) → total + pageCount + first 3 mapVod outputs
 *   4. Stops on first error per URL; prints sanitized diagnosis.
 *
 * Output is intentionally JSON-ish: easy to copy/paste back to chat for the
 * user to confirm before we write Collector rows + run a real collection.
 */
import { JsonV10Adapter, type AdapterCtx } from '../src/source/index.js';

const DEFAULT_TIMEOUT_MS = 15_000;

interface ProbeResult {
  url: string;
  health: Awaited<ReturnType<JsonV10Adapter['healthCheck']>>;
  categoryCount?: number;
  categorySample?: Array<{ id: string; name: string }>;
  listSummary?: { page: number; pageCount: number; total: number; itemCount: number };
  itemSamples?: Array<Record<string, unknown>>;
  fatal?: string;
}

async function probe(url: string): Promise<ProbeResult> {
  const adapter = new JsonV10Adapter((msg) => {
    // eslint-disable-next-line no-console
    console.warn(`  [warn] ${msg}`);
  });

  const ctx: AdapterCtx = {
    apiUrl: url,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    fetcher: globalThis.fetch.bind(globalThis),
  };

  const result: ProbeResult = {
    url,
    health: { ok: false, latencyMs: 0 },
  };

  // 1. healthCheck
  result.health = await adapter.healthCheck(ctx);
  if (!result.health.ok) {
    result.fatal = `healthCheck failed: ${result.health.error ?? '(no error)'}`;
    return result;
  }

  // 2. fetchCategories
  try {
    const cats = await adapter.fetchCategories(ctx);
    result.categoryCount = cats.length;
    result.categorySample = cats.slice(0, 10).map((c) => ({
      id: c.sourceTypeId,
      name: c.sourceTypeName,
    }));
  } catch (err) {
    result.fatal = `fetchCategories threw: ${err instanceof Error ? err.message : String(err)}`;
    return result;
  }

  // 3. fetchList(page 1)
  try {
    const page = await adapter.fetchList({ page: 1 }, ctx);
    result.listSummary = {
      page: page.page,
      pageCount: page.pageCount,
      total: page.total,
      itemCount: page.items.length,
    };
    result.itemSamples = page.items.slice(0, 3).map((v) => ({
      sourceId: v.sourceId,
      title: v.title,
      titleAlt: v.titleAlt ?? null,
      year: v.year ?? null,
      region: v.region ?? null,
      director: v.director ?? null,
      sourceTypeName: v.sourceTypeName,
      poster: v.poster ?? null,
      rating: v.rating ?? null,
      lineCount: v.lines.length,
      lineNames: v.lines.map((l) => l.name),
      firstLineEpisodeCount: v.lines[0]?.episodes.length ?? 0,
      firstEpisodeUrl: v.lines[0]?.episodes[0]?.url ?? null,
      firstEpisodeNeedParse: v.lines[0]?.episodes[0]?.needParse ?? null,
      introPreview: v.intro ? v.intro.slice(0, 80) + (v.intro.length > 80 ? '…' : '') : null,
    }));
  } catch (err) {
    result.fatal = `fetchList threw: ${err instanceof Error ? err.message : String(err)}`;
    return result;
  }

  return result;
}

async function main(): Promise<void> {
  const urls = process.argv.slice(2);
  if (urls.length === 0) {
    // eslint-disable-next-line no-console
    console.error('usage: pnpm --filter @nebula/adapters probe <url...>');
    process.exit(2);
  }

  const allResults: ProbeResult[] = [];
  for (const url of urls) {
    // eslint-disable-next-line no-console
    console.log(`\n=== probing: ${url} ===`);
    try {
      const r = await probe(url);
      allResults.push(r);

      // eslint-disable-next-line no-console
      console.log(
        `health.ok=${r.health.ok} latency=${r.health.latencyMs}ms total=${r.health.totalReported ?? '?'}`,
      );
      if (r.fatal) {
        // eslint-disable-next-line no-console
        console.log(`FATAL: ${r.fatal}`);
        continue;
      }
      // eslint-disable-next-line no-console
      console.log(`categories: ${r.categoryCount} (sample: ${JSON.stringify(r.categorySample)})`);
      // eslint-disable-next-line no-console
      console.log(
        `list page1: total=${r.listSummary?.total} pageCount=${r.listSummary?.pageCount} items=${r.listSummary?.itemCount}`,
      );
      // eslint-disable-next-line no-console
      console.log('itemSamples:');
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(r.itemSamples, null, 2));
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error(`UNCAUGHT ERROR for ${url}:`, err);
      allResults.push({
        url,
        health: { ok: false, latencyMs: 0 },
        fatal: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // eslint-disable-next-line no-console
  console.log('\n=== summary ===');
  for (const r of allResults) {
    const status = r.fatal ? `FATAL (${r.fatal})` : `OK total=${r.listSummary?.total}`;
    // eslint-disable-next-line no-console
    console.log(`  ${r.url} → ${status}`);
  }
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('fatal', err);
  process.exit(1);
});
