import { describe, expect, it } from 'vitest';

import { slugify, slugifyTitle } from '../slug.js';

describe('slugify', () => {
  it('lowercases and replaces punctuation with dashes', () => {
    expect(slugify('Hello, World!')).toBe('hello-world');
  });

  it('collapses repeated separators', () => {
    expect(slugify('foo --- bar ___ baz')).toBe('foo-bar-baz');
  });

  it('trims leading/trailing dashes', () => {
    expect(slugify('  --foo--  ')).toBe('foo');
  });

  it('strips accents via NFKD', () => {
    expect(slugify('Crème Brûlée')).toBe('creme-brulee');
  });

  it('returns empty for pure CJK', () => {
    expect(slugify('黑客帝国')).toBe('');
  });
});

describe('slugifyTitle', () => {
  it('falls back to a stable hash for CJK-only titles', () => {
    const a = slugifyTitle('黑客帝国');
    const b = slugifyTitle('黑客帝国');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{10}$/);
  });

  it('appends year when provided', () => {
    expect(slugifyTitle('The Matrix', 1999)).toBe('the-matrix-1999');
  });

  it('different titles never collide on hash fallback', () => {
    expect(slugifyTitle('黑客帝国')).not.toBe(slugifyTitle('星际穿越'));
  });

  it('CJK + year combines hash + year', () => {
    expect(slugifyTitle('三体', 2023)).toMatch(/^[0-9a-f]{10}-2023$/);
  });
});
