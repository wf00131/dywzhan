import { describe, expect, it } from 'vitest';

import { fingerprintOf, firstDirector, normalizeTitle } from '../fingerprint.js';

describe('normalizeTitle', () => {
  it('lowercases', () => {
    expect(normalizeTitle('Matrix')).toBe('matrix');
  });

  it('strips whitespace', () => {
    expect(normalizeTitle('  三  体 ')).toBe('三体');
  });

  it('strips punctuation', () => {
    expect(normalizeTitle('黑客帝国-1999')).toBe('黑客帝国1999');
    expect(normalizeTitle('色，戒')).toBe('色戒');
  });

  it('NFKC normalizes fullwidth → halfwidth', () => {
    expect(normalizeTitle('ＡＢＣ')).toBe('abc');
  });

  it('returns empty string for null/undefined', () => {
    expect(normalizeTitle(null)).toBe('');
    expect(normalizeTitle(undefined)).toBe('');
    expect(normalizeTitle('')).toBe('');
  });
});

describe('firstDirector', () => {
  it('takes first when comma-separated', () => {
    expect(firstDirector('诺兰,沃卓斯基')).toBe('诺兰');
  });

  it('handles fullwidth comma', () => {
    expect(firstDirector('诺兰，沃卓斯基')).toBe('诺兰');
  });

  it('handles slash and pipe', () => {
    expect(firstDirector('A/B')).toBe('a');
    expect(firstDirector('A|B')).toBe('a');
  });

  it('returns empty for null', () => {
    expect(firstDirector(null)).toBe('');
  });
});

describe('fingerprintOf', () => {
  it('produces deterministic hash for same inputs', () => {
    const a = fingerprintOf({ title: '三体', year: 2023, director: '杨磊' });
    const b = fingerprintOf({ title: '三体', year: 2023, director: '杨磊' });
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{40}$/); // SHA-1 length
  });

  it('treats whitespace + punctuation differences as identical', () => {
    const a = fingerprintOf({ title: ' 三体 ', year: 2023, director: '杨磊' });
    const b = fingerprintOf({ title: '《三体》', year: 2023, director: '杨磊' });
    expect(a).toBe(b);
  });

  it('different years produce different hashes (remakes stay split)', () => {
    const a = fingerprintOf({ title: '教父', year: 1972, director: '科波拉' });
    const b = fingerprintOf({ title: '教父', year: 2025, director: '科波拉' });
    expect(a).not.toBe(b);
  });

  it('multi-director collapses to first director', () => {
    const a = fingerprintOf({ title: 'X', year: 2024, director: '诺兰,沃卓斯基' });
    const b = fingerprintOf({ title: 'X', year: 2024, director: '诺兰' });
    expect(a).toBe(b);
  });

  it('Latin lowercase normalizes', () => {
    const a = fingerprintOf({ title: 'The Matrix', year: 1999, director: 'wachowski' });
    const b = fingerprintOf({ title: 'THE  MATRIX', year: 1999, director: 'Wachowski' });
    expect(a).toBe(b);
  });

  it('null year and year 0 are NOT collapsed (?? only treats null/undefined as empty)', () => {
    const a = fingerprintOf({ title: 'X', director: 'Y' });
    const b = fingerprintOf({ title: 'X', year: 0, director: 'Y' });
    // null/undefined → '' but 0 stays as 0. We treat year=0 as a real value;
    // the surrounding application validates that years are sane (≥ 1900).
    expect(a).not.toBe(b);
  });
});
