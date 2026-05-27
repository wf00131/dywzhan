import { describe, expect, it, vi } from 'vitest';

import { buildUrl, looksLikeNeedParse, parsePlayLines, parseYear, stripHtml } from '../parse.js';

describe('parsePlayLines', () => {
  it('returns [] for empty input', () => {
    expect(parsePlayLines('', '')).toEqual([]);
    expect(parsePlayLines(null, null)).toEqual([]);
    expect(parsePlayLines(undefined, undefined)).toEqual([]);
    expect(parsePlayLines('LINE', '')).toEqual([]);
    expect(parsePlayLines('', 'ep1$u1')).toEqual([]);
  });

  it('parses a single line with one episode', () => {
    const out = parsePlayLines('ZUIZIYUN', '第1集$https://x/1.m3u8');
    expect(out).toEqual([
      {
        name: 'ZUIZIYUN',
        episodes: [{ index: 1, title: '第1集', url: 'https://x/1.m3u8', needParse: false }],
      },
    ]);
  });

  it('parses two lines with multiple episodes each', () => {
    const out = parsePlayLines(
      'A$$$B',
      '第1集$https://a/1.m3u8#第2集$https://a/2.m3u8$$$EP1$https://b/1.m3u8',
    );
    expect(out).toHaveLength(2);
    expect(out[0]?.name).toBe('A');
    expect(out[0]?.episodes).toHaveLength(2);
    expect(out[0]?.episodes[1]?.url).toBe('https://a/2.m3u8');
    expect(out[1]?.name).toBe('B');
    expect(out[1]?.episodes).toHaveLength(1);
  });

  it('truncates and warns when group counts mismatch', () => {
    const onWarn = vi.fn();
    const out = parsePlayLines('A$$$B$$$C', 'a$u1$$$b$u2', { onWarn });
    expect(out).toHaveLength(2);
    expect(onWarn).toHaveBeenCalled();
    expect(onWarn.mock.calls[0]?.[0]).toMatch(/mismatch/);
  });

  it('handles missing episode title (no `name$`)', () => {
    const out = parsePlayLines('LINE', 'https://x/1.m3u8');
    expect(out[0]?.episodes[0]?.title).toBeUndefined();
    expect(out[0]?.episodes[0]?.url).toBe('https://x/1.m3u8');
  });

  it('skips episodes with empty URL and warns', () => {
    const onWarn = vi.fn();
    const out = parsePlayLines('LINE', '第1集$#第2集$https://x/2.m3u8', { onWarn });
    expect(out[0]?.episodes).toHaveLength(1);
    expect(out[0]?.episodes[0]?.url).toBe('https://x/2.m3u8');
    // Re-indexed to 1, not 2 (since the bad one was dropped before placement)
    expect(out[0]?.episodes[0]?.index).toBe(1);
    expect(onWarn).toHaveBeenCalled();
  });

  it('strips BOM and trims', () => {
    const out = parsePlayLines('﻿LINE', '﻿第1集$https://x/1.m3u8 ');
    expect(out[0]?.name).toBe('LINE');
    expect(out[0]?.episodes[0]?.url).toBe('https://x/1.m3u8');
  });

  it('falls back to line-N name when name segment is empty', () => {
    const out = parsePlayLines('$$$B', 'a$u1$$$b$u2');
    expect(out[0]?.name).toBe('line-1');
    expect(out[1]?.name).toBe('B');
  });

  it('flags needParse on iframe URLs', () => {
    const out = parsePlayLines('LINE', '第1集$https://x.com/iframe.html?vid=abc');
    expect(out[0]?.episodes[0]?.needParse).toBe(true);
  });

  it('does not flag needParse on direct m3u8', () => {
    const out = parsePlayLines('LINE', '第1集$https://cdn/01.m3u8?token=abc');
    expect(out[0]?.episodes[0]?.needParse).toBe(false);
  });
});

describe('looksLikeNeedParse', () => {
  it('m3u8 / mp4 / flv / ts → false', () => {
    expect(looksLikeNeedParse('https://x.com/a.m3u8')).toBe(false);
    expect(looksLikeNeedParse('https://x.com/a.mp4')).toBe(false);
    expect(looksLikeNeedParse('https://x.com/a.flv')).toBe(false);
    expect(looksLikeNeedParse('https://x.com/segment.ts?seq=1')).toBe(false);
  });

  it('iframe / embed / player.html → true', () => {
    expect(looksLikeNeedParse('https://x.com/iframe?id=1')).toBe(true);
    expect(looksLikeNeedParse('https://x.com/embed/abc')).toBe(true);
    expect(looksLikeNeedParse('https://x.com/player.html')).toBe(true);
  });

  it('?url= style parser link → true', () => {
    expect(looksLikeNeedParse('https://jx.com/?url=base64')).toBe(true);
  });

  it('unknown scheme → true (safer to delegate to parser pool)', () => {
    expect(looksLikeNeedParse('https://x.com/play')).toBe(true);
  });
});

describe('parseYear', () => {
  it('numeric input', () => {
    expect(parseYear(2024)).toBe(2024);
  });

  it('plain string', () => {
    expect(parseYear('2024')).toBe(2024);
  });

  it('extracts from string with suffix', () => {
    expect(parseYear('2024年')).toBe(2024);
  });

  it('extracts first 4-digit run', () => {
    expect(parseYear('上映：2024 / 续集：2026')).toBe(2024);
  });

  it('rejects out-of-range years', () => {
    expect(parseYear('1899')).toBeUndefined();
    expect(parseYear('3000')).toBeUndefined();
  });

  it('returns undefined for empty/null', () => {
    expect(parseYear(null)).toBeUndefined();
    expect(parseYear(undefined)).toBeUndefined();
    expect(parseYear('')).toBeUndefined();
    expect(parseYear('abc')).toBeUndefined();
  });
});

describe('stripHtml', () => {
  it('returns undefined for empty/null', () => {
    expect(stripHtml('')).toBeUndefined();
    expect(stripHtml(null)).toBeUndefined();
    expect(stripHtml(undefined)).toBeUndefined();
  });

  it('strips simple tags', () => {
    expect(stripHtml('<p>hello <b>world</b></p>')).toBe('hello world');
  });

  it('drops script and style content entirely', () => {
    expect(stripHtml('<p>safe</p><script>alert(1)</script>')).toBe('safe');
    expect(stripHtml('<style>.x{}</style>visible')).toBe('visible');
  });

  it('decodes common entities', () => {
    expect(stripHtml('Tom &amp; Jerry')).toBe('Tom & Jerry');
    expect(stripHtml('&quot;quoted&quot;')).toBe('"quoted"');
    expect(stripHtml('&nbsp;a&nbsp;b&nbsp;')).toBe('a b');
  });

  it('collapses whitespace', () => {
    expect(stripHtml('  a   b\n\t c  ')).toBe('a b c');
  });
});

describe('buildUrl', () => {
  it('appends query', () => {
    expect(buildUrl('https://x.com/api', { ac: 'detail', pg: '1' })).toBe(
      'https://x.com/api?ac=detail&pg=1',
    );
  });

  it('preserves existing path query and overwrites collisions', () => {
    expect(buildUrl('https://x.com/api?key=abc', { ac: 'detail' })).toBe(
      'https://x.com/api?key=abc&ac=detail',
    );
    expect(buildUrl('https://x.com/api?ac=list', { ac: 'detail' })).toBe(
      'https://x.com/api?ac=detail',
    );
  });
});
