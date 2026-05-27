import { describe, expect, it } from 'vitest';

import {
  cuidSchema,
  cursorPaginationSchema,
  emailSchema,
  offsetPaginationSchema,
  paginatedResultSchema,
  slugSchema,
} from '../api/common.js';

describe('cuidSchema', () => {
  it('accepts a real cuid', () => {
    expect(cuidSchema.parse('clx9k1z2j0000abcdefg12345')).toBeTypeOf('string');
  });

  it('rejects uppercase / punctuation', () => {
    expect(() => cuidSchema.parse('CLXBAD')).toThrow();
    expect(() => cuidSchema.parse('foo-bar-baz-1234567890')).toThrow();
  });

  it('rejects too short', () => {
    expect(() => cuidSchema.parse('short')).toThrow();
  });
});

describe('slugSchema', () => {
  it('accepts kebab-case', () => {
    expect(slugSchema.parse('three-body-2023')).toBe('three-body-2023');
  });

  it('rejects uppercase', () => {
    expect(() => slugSchema.parse('Three-Body')).toThrow();
  });

  it('rejects leading/trailing dash', () => {
    expect(() => slugSchema.parse('-foo')).toThrow();
    expect(() => slugSchema.parse('foo-')).toThrow();
  });

  it('rejects double dash', () => {
    expect(() => slugSchema.parse('foo--bar')).toThrow();
  });
});

describe('emailSchema', () => {
  it('lowercases on parse', () => {
    expect(emailSchema.parse('Foo@Example.COM')).toBe('foo@example.com');
  });

  it('rejects malformed', () => {
    expect(() => emailSchema.parse('not-an-email')).toThrow();
  });
});

describe('offsetPaginationSchema', () => {
  it('coerces strings to numbers', () => {
    const v = offsetPaginationSchema.parse({ page: '3', pageSize: '50' });
    expect(v).toEqual({ page: 3, pageSize: 50 });
  });

  it('applies defaults', () => {
    expect(offsetPaginationSchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('caps pageSize at 100', () => {
    expect(() => offsetPaginationSchema.parse({ pageSize: 1000 })).toThrow();
  });

  it('rejects page = 0', () => {
    expect(() => offsetPaginationSchema.parse({ page: 0 })).toThrow();
  });
});

describe('cursorPaginationSchema', () => {
  it('cursor is optional', () => {
    expect(cursorPaginationSchema.parse({})).toEqual({ pageSize: 20 });
  });

  it('passes cursor through', () => {
    const v = cursorPaginationSchema.parse({ cursor: 'eyJpZCI6MX0=' });
    expect(v.cursor).toBe('eyJpZCI6MX0=');
  });
});

describe('paginatedResultSchema', () => {
  it('wraps items + meta correctly', () => {
    const schema = paginatedResultSchema(slugSchema);
    const result = schema.parse({
      items: ['foo', 'bar-baz'],
      total: 100,
      page: 2,
      pageSize: 20,
      hasMore: true,
    });
    expect(result.items).toHaveLength(2);
    expect(result.hasMore).toBe(true);
  });

  it('rejects invalid item shape', () => {
    const schema = paginatedResultSchema(slugSchema);
    expect(() =>
      schema.parse({ items: ['NotASlug'], total: 1, page: 1, pageSize: 20, hasMore: false }),
    ).toThrow();
  });
});
