import { describe, expect, it } from 'vitest';

import {
  addDays,
  addSeconds,
  DAY,
  HOUR,
  isExpired,
  MINUTE,
  nowUnixSeconds,
  SECOND,
  toIsoUtc,
} from '../time.js';

describe('time constants', () => {
  it('SECOND/MINUTE/HOUR/DAY are coherent', () => {
    expect(MINUTE).toBe(60 * SECOND);
    expect(HOUR).toBe(60 * MINUTE);
    expect(DAY).toBe(24 * HOUR);
  });
});

describe('nowUnixSeconds', () => {
  it('returns an integer near current time', () => {
    const t = nowUnixSeconds();
    expect(Number.isInteger(t)).toBe(true);
    expect(Math.abs(t - Math.floor(Date.now() / 1000))).toBeLessThanOrEqual(1);
  });
});

describe('addSeconds / addDays', () => {
  it('addSeconds shifts forward', () => {
    const d = new Date('2026-01-01T00:00:00Z');
    expect(addSeconds(d, 60).toISOString()).toBe('2026-01-01T00:01:00.000Z');
  });

  it('addSeconds shifts backward with negatives', () => {
    const d = new Date('2026-01-01T00:01:00Z');
    expect(addSeconds(d, -60).toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('addDays handles month boundaries (UTC-stable)', () => {
    const d = new Date('2026-01-31T12:00:00Z');
    expect(addDays(d, 1).toISOString()).toBe('2026-02-01T12:00:00.000Z');
  });
});

describe('isExpired', () => {
  it('Date in past is expired', () => {
    expect(isExpired(new Date(Date.now() - 1000))).toBe(true);
  });

  it('Date in future is not expired', () => {
    expect(isExpired(new Date(Date.now() + 60_000))).toBe(false);
  });

  it('Unix epoch number in past is expired', () => {
    expect(isExpired(Math.floor(Date.now() / 1000) - 60)).toBe(true);
  });
});

describe('toIsoUtc', () => {
  it('always uses Z suffix', () => {
    expect(toIsoUtc(new Date('2026-01-01T00:00:00Z'))).toBe('2026-01-01T00:00:00.000Z');
  });
});
