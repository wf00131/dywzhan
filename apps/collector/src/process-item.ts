/**
 * processItem — the de-dup-and-upsert pipeline that turns one normalized
 * RawVod into Vod / VodSource / VodEpisode rows.
 *
 * Spec: docs/05-collector-integration.md §3.1 - §3.3.
 *
 * Contract:
 *   - Runs each item inside a single Prisma transaction.
 *   - Looks up by fingerprint → decides between create vs attach.
 *   - Maintains both `VodSource` and `VodEpisode` rows for every line.
 *   - Applies CategoryMap when a mapping exists; silent skip otherwise.
 *   - Returns `{ kind, vodId }` so the calling job can tally counters.
 *
 * Concurrency: the (collectorId, sourceCode) UNIQUE index makes line-level
 * UPSERT safe under concurrent collectors. The fingerprint UNIQUE index
 * serializes new-Vod creation across collectors of the same title-year-director.
 */
import { fingerprintOf, slugifyTitle } from '@nebula/shared/utils';
import type { RawEpisode, RawSourceLine, RawVod } from '@nebula/adapters/source';
import { prisma } from '@nebula/db';
import type { Prisma, VodStatus, VodType } from '@prisma/client';

export type ProcessResultKind = 'inserted' | 'attached';

export interface ProcessResult {
  kind: ProcessResultKind;
  vodId: string;
  /** True when the source-side category had no map → skipped category attach. */
  unmappedCategory?: boolean;
}

const KNOWN_VOD_TYPES = new Set<VodType>(['MOVIE', 'SERIES', 'ANIME', 'VARIETY', 'DOC', 'SHORT']);

/**
 * Heuristic: V10 sites use type names like "动作片", "国产剧", "动漫", "综艺",
 * "纪录片". We coarse-match those into the Vod schema's six enum values.
 *
 * The CategoryMap is the *authoritative* type signal; this only fires when
 * map is missing and we still need to seed Vod.type for the new row.
 */
function inferType(rawVod: RawVod): VodType {
  const t = rawVod.sourceTypeName ?? '';
  if (t.includes('剧')) return 'SERIES';
  if (t.includes('综艺')) return 'VARIETY';
  if (t.includes('动漫') || t.includes('动画')) return 'ANIME';
  if (t.includes('纪录')) return 'DOC';
  if (t.includes('短片') || t.includes('微电影')) return 'SHORT';
  return 'MOVIE';
}

function inferStatus(rawVod: RawVod): VodStatus {
  // Multi-episode + small episode count → likely ongoing; the merger pass can
  // promote this to FINISHED later when source-side metadata signals so.
  const epCount = rawVod.lines[0]?.episodes.length ?? 0;
  if (epCount > 1 && epCount < 60) return 'ONGOING';
  return 'FINISHED';
}

async function uniqueSlug(tx: Prisma.TransactionClient, base: string): Promise<string> {
  for (let suffix = 0; suffix < 10; suffix++) {
    const candidate = suffix === 0 ? base : `${base}-${suffix + 1}`;
    const conflict = await tx.vod.findUnique({ where: { slug: candidate } });
    if (!conflict) return candidate;
  }
  // Highly unlikely; fall back to a random suffix.
  return `${base}-${Math.random().toString(36).slice(2, 8)}`;
}

async function upsertSourceAndEpisodes(
  tx: Prisma.TransactionClient,
  vodId: string,
  collectorId: string,
  rawVod: RawVod,
): Promise<void> {
  const lines: RawSourceLine[] = rawVod.lines.length > 0 ? rawVod.lines : [];
  for (const line of lines) {
    const sourceCode = `${rawVod.sourceId}:${line.name}`;
    const source = await tx.vodSource.upsert({
      where: { collectorId_sourceCode: { collectorId, sourceCode } },
      update: { qualityTag: line.name },
      create: { vodId, collectorId, sourceCode, qualityTag: line.name },
    });

    const incomingIndices = line.episodes.map((e: RawEpisode) => e.index);
    if (incomingIndices.length > 0) {
      await tx.vodEpisode.deleteMany({
        where: { sourceId: source.id, index: { notIn: incomingIndices } },
      });
    }

    for (const ep of line.episodes) {
      await tx.vodEpisode.upsert({
        where: { sourceId_index: { sourceId: source.id, index: ep.index } },
        update: {
          url: ep.url,
          title: ep.title ?? null,
          needParse: ep.needParse ?? false,
        },
        create: {
          sourceId: source.id,
          index: ep.index,
          title: ep.title ?? null,
          url: ep.url,
          needParse: ep.needParse ?? false,
        },
      });
    }
  }
}

async function applyCategoryMap(
  tx: Prisma.TransactionClient,
  vodId: string,
  collectorId: string,
  sourceTypeId: string,
): Promise<boolean> {
  const map = await tx.categoryMap.findUnique({
    where: { collectorId_sourceTypeId: { collectorId, sourceTypeId } },
  });
  if (!map) return false;
  await tx.vodCategory.upsert({
    where: { vodId_categoryId: { vodId, categoryId: map.categoryId } },
    update: {},
    create: { vodId, categoryId: map.categoryId },
  });
  return true;
}

export async function processItem(rawVod: RawVod, collectorId: string): Promise<ProcessResult> {
  const fp = fingerprintOf({
    title: rawVod.title,
    ...(rawVod.year !== undefined && { year: rawVod.year }),
    ...(rawVod.director !== undefined && { director: rawVod.director }),
  });

  return await prisma.$transaction(async (tx) => {
    const existing = await tx.vod.findUnique({
      where: { fingerprint: fp },
      select: { id: true, deletedAt: true },
    });

    let vodId: string;
    let kind: ProcessResultKind;

    if (!existing) {
      const slugBase = slugifyTitle(rawVod.title, rawVod.year ?? null);
      const slug = await uniqueSlug(tx, slugBase);
      const inferred = inferType(rawVod);
      const type: VodType = KNOWN_VOD_TYPES.has(inferred) ? inferred : 'MOVIE';

      const created = await tx.vod.create({
        data: {
          slug,
          fingerprint: fp,
          title: rawVod.title,
          titleAlt: rawVod.titleAlt ?? null,
          year: rawVod.year ?? null,
          region: rawVod.region ?? null,
          language: rawVod.language ?? null,
          duration: rawVod.duration ?? null,
          director: rawVod.director ?? null,
          cast: rawVod.cast ?? null,
          intro: rawVod.intro ?? null,
          poster: rawVod.poster ?? null,
          rating: rawVod.rating ?? null,
          type,
          status: inferStatus(rawVod),
        },
      });
      vodId = created.id;
      kind = 'inserted';
    } else {
      vodId = existing.id;
      kind = 'attached';

      // If a previously soft-deleted Vod re-appears in a feed we revive it.
      if (existing.deletedAt) {
        await tx.vod.update({ where: { id: vodId }, data: { deletedAt: null } });
      }
    }

    await upsertSourceAndEpisodes(tx, vodId, collectorId, rawVod);
    const mapped = await applyCategoryMap(tx, vodId, collectorId, rawVod.sourceTypeId);

    const result: ProcessResult = { kind, vodId };
    if (!mapped) result.unmappedCategory = true;
    return result;
  });
}
