/**
 * JsonV10Adapter integration-ish test — drives the full happy + error paths
 * via a fake fetcher. No network involved.
 */
import { describe, expect, it, vi } from 'vitest';

import { JsonV10Adapter, type V10Row } from '../index.js';

function makeRow(overrides: Partial<V10Row> = {}): V10Row {
  return {
    vod_id: 12345,
    type_id: 1,
    type_name: '动作片',
    vod_name: '黑客帝国',
    vod_sub: 'Matrix',
    vod_pic: 'https://example.com/p.jpg',
    vod_year: '1999',
    vod_area: '美国',
    vod_lang: '英语',
    vod_director: '沃卓斯基',
    vod_actor: '基努·里维斯,劳伦斯·菲什伯恩',
    vod_blurb: '一名程序员发现现实只是机器构建的幻象。',
    vod_score: '9.3',
    vod_play_from: 'ZUIZIYUN$$$BEIWANG',
    vod_play_url:
      '第01集$https://a.cdn/01.m3u8#第02集$https://a.cdn/02.m3u8$$$第01集$https://b.cdn/01.m3u8',
    ...overrides,
  };
}

function fakeFetcher(body: unknown, init: { status?: number; ok?: boolean } = {}) {
  return vi.fn(
    async () =>
      new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status: init.status ?? 200,
        headers: { 'content-type': 'application/json' },
      }),
  ) as unknown as typeof fetch;
}

const baseCtx = {
  apiUrl: 'https://example.com/api.php/provide/vod/',
  timeoutMs: 5000,
  fetcher: fakeFetcher({ code: 1, page: 1, pagecount: 1, total: 0, list: [] }),
};

describe('JsonV10Adapter.mapVod', () => {
  const adapter = new JsonV10Adapter();

  it('happy path: maps all standard fields', () => {
    const v = adapter.mapVod(makeRow());
    expect(v.sourceId).toBe('12345');
    expect(v.title).toBe('黑客帝国');
    expect(v.titleAlt).toBe('Matrix');
    expect(v.year).toBe(1999);
    expect(v.region).toBe('美国');
    expect(v.director).toBe('沃卓斯基');
    expect(v.intro).toBeDefined();
    expect(v.poster).toBe('https://example.com/p.jpg');
    expect(v.rating).toBe(9.3);
    expect(v.sourceTypeId).toBe('1');
    expect(v.sourceTypeName).toBe('动作片');
  });

  it('builds two source lines from $$$ split', () => {
    const v = adapter.mapVod(makeRow());
    expect(v.lines).toHaveLength(2);
    expect(v.lines[0]?.name).toBe('ZUIZIYUN');
    expect(v.lines[0]?.episodes).toHaveLength(2);
    expect(v.lines[1]?.name).toBe('BEIWANG');
    expect(v.lines[1]?.episodes).toHaveLength(1);
  });

  it('exposes lines[0].episodes via shortcut field', () => {
    const v = adapter.mapVod(makeRow());
    expect(v.episodes).toBe(v.lines[0]?.episodes);
  });

  it('falls back to vod_en when vod_sub is empty', () => {
    expect(adapter.mapVod(makeRow({ vod_sub: '', vod_en: 'the-matrix' })).titleAlt).toBe(
      'the-matrix',
    );
  });

  it('omits titleAlt when both subs are empty', () => {
    const v = adapter.mapVod(makeRow({ vod_sub: '', vod_en: '' }));
    expect(v.titleAlt).toBeUndefined();
  });

  it('rejects out-of-band rating', () => {
    expect(adapter.mapVod(makeRow({ vod_score: '99' })).rating).toBeUndefined();
    expect(adapter.mapVod(makeRow({ vod_score: '-1' })).rating).toBeUndefined();
    expect(adapter.mapVod(makeRow({ vod_score: '' })).rating).toBeUndefined();
  });

  it('strips HTML from intro', () => {
    const v = adapter.mapVod(
      makeRow({
        vod_blurb: '',
        vod_content: '<p>hello <b>world</b></p><script>x</script>',
      }),
    );
    expect(v.intro).toBe('hello world');
  });

  it('handles empty play_url cleanly (lines=[], episodes=[])', () => {
    const v = adapter.mapVod(makeRow({ vod_play_from: '', vod_play_url: '' }));
    expect(v.lines).toEqual([]);
    expect(v.episodes).toEqual([]);
  });

  it('keeps original payload in raw', () => {
    const row = makeRow();
    const v = adapter.mapVod(row);
    expect(v.raw).toBe(row);
  });
});

describe('JsonV10Adapter.fetchList', () => {
  it('builds the V10 detail URL with all params', async () => {
    const fetcher = fakeFetcher({
      code: 1,
      page: 2,
      pagecount: 5,
      total: 150,
      list: [makeRow()],
    });
    const adapter = new JsonV10Adapter();
    const page = await adapter.fetchList(
      { hours: 24, typeId: '7', page: 2, pageSize: 50 },
      { ...baseCtx, fetcher },
    );

    expect(page.page).toBe(2);
    expect(page.pageCount).toBe(5);
    expect(page.total).toBe(150);
    expect(page.items).toHaveLength(1);

    const calledUrl = (fetcher as unknown as { mock: { calls: [string][] } }).mock.calls[0]![0];
    expect(calledUrl).toContain('ac=detail');
    expect(calledUrl).toContain('h=24');
    expect(calledUrl).toContain('t=7');
    expect(calledUrl).toContain('pg=2');
    expect(calledUrl).toContain('pagesize=50');
  });

  it('throws V10ProtocolError when code != 1', async () => {
    const adapter = new JsonV10Adapter();
    const fetcher = fakeFetcher({ code: 0, msg: 'forbidden' });
    await expect(adapter.fetchList({}, { ...baseCtx, fetcher })).rejects.toThrow(/code=0/);
  });

  it('throws V10HttpError on non-2xx', async () => {
    const adapter = new JsonV10Adapter();
    const fetcher = vi.fn(
      async () => new Response('Internal Server Error', { status: 500 }),
    ) as unknown as typeof fetch;
    await expect(adapter.fetchList({}, { ...baseCtx, fetcher })).rejects.toThrow(/HTTP 500/);
  });

  it('throws V10ProtocolError on malformed JSON', async () => {
    const adapter = new JsonV10Adapter();
    const fetcher = fakeFetcher('<html>not json</html>');
    await expect(adapter.fetchList({}, { ...baseCtx, fetcher })).rejects.toThrow(/malformed JSON/);
  });
});

describe('JsonV10Adapter.healthCheck', () => {
  it('reports ok when code=1', async () => {
    const adapter = new JsonV10Adapter();
    const fetcher = fakeFetcher({ code: 1, total: 5000 });
    const r = await adapter.healthCheck({ ...baseCtx, fetcher });
    expect(r.ok).toBe(true);
    expect(r.totalReported).toBe(5000);
    expect(r.error).toBeUndefined();
    expect(r.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('reports !ok when code != 1', async () => {
    const adapter = new JsonV10Adapter();
    const fetcher = fakeFetcher({ code: -1, msg: 'banned' });
    const r = await adapter.healthCheck({ ...baseCtx, fetcher });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('code=-1');
  });

  it('reports !ok on network error (does not throw)', async () => {
    const adapter = new JsonV10Adapter();
    const fetcher = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    const r = await adapter.healthCheck({ ...baseCtx, fetcher });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/ECONNREFUSED/);
  });
});

describe('JsonV10Adapter.fetchCategories', () => {
  it('maps class[] to RawCategory[]', async () => {
    const adapter = new JsonV10Adapter();
    const fetcher = fakeFetcher({
      code: 1,
      class: [
        { type_id: 1, type_name: '动作片', type_pid: 0 },
        { type_id: 11, type_name: '武打片', type_pid: 1 },
      ],
    });
    const cats = await adapter.fetchCategories({ ...baseCtx, fetcher });
    expect(cats).toEqual([
      { sourceTypeId: '1', sourceTypeName: '动作片' },
      { sourceTypeId: '11', sourceTypeName: '武打片', parentId: '1' },
    ]);
  });
});
