import { describe, expect, it } from 'vitest';

import {
  createCommentRequestSchema,
  createDanmakuRequestSchema,
  listDanmakusRequestSchema,
  reportRequestSchema,
} from '../api/community.js';

describe('createCommentRequestSchema', () => {
  it('trims content', () => {
    const v = createCommentRequestSchema.parse({ content: '  hello  ' });
    expect(v.content).toBe('hello');
  });

  it('rejects empty after trim', () => {
    expect(() => createCommentRequestSchema.parse({ content: '   ' })).toThrow();
  });

  it('rejects > 2000 chars', () => {
    expect(() => createCommentRequestSchema.parse({ content: 'x'.repeat(2001) })).toThrow();
  });

  it('accepts optional rating in range', () => {
    expect(createCommentRequestSchema.parse({ content: 'ok', rating: 8 }).rating).toBe(8);
    expect(() => createCommentRequestSchema.parse({ content: 'ok', rating: 11 })).toThrow();
  });
});

describe('createDanmakuRequestSchema', () => {
  it('default color is white', () => {
    const v = createDanmakuRequestSchema.parse({ episodeIndex: 1, time: 10, text: '666' });
    expect(v.color).toBe('#FFFFFF');
    expect(v.mode).toBe('SCROLL');
  });

  it('rejects invalid color', () => {
    expect(() =>
      createDanmakuRequestSchema.parse({ episodeIndex: 1, time: 0, text: 'x', color: 'red' }),
    ).toThrow();
  });

  it('caps fontSize', () => {
    expect(() =>
      createDanmakuRequestSchema.parse({
        episodeIndex: 1,
        time: 0,
        text: 'x',
        fontSize: 999,
      }),
    ).toThrow();
  });

  it('rejects 100+ char text', () => {
    expect(() =>
      createDanmakuRequestSchema.parse({ episodeIndex: 1, time: 0, text: 'x'.repeat(101) }),
    ).toThrow();
  });
});

describe('listDanmakusRequestSchema', () => {
  it('coerces query strings to numbers', () => {
    const v = listDanmakusRequestSchema.parse({ ep: '2', from: '0', to: '60' });
    expect(v.ep).toBe(2);
    expect(v.from).toBe(0);
    expect(v.to).toBe(60);
  });

  it('default limit', () => {
    const v = listDanmakusRequestSchema.parse({ ep: 1 });
    expect(v.limit).toBe(500);
  });
});

describe('reportRequestSchema', () => {
  it('detail is optional and trimmed', () => {
    const v = reportRequestSchema.parse({ reason: 'SPAM', detail: '  abuse  ' });
    expect(v.detail).toBe('abuse');
  });

  it('rejects invalid reason', () => {
    expect(() => reportRequestSchema.parse({ reason: 'OTHER_BAD' })).toThrow();
  });
});
