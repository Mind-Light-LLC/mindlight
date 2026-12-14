import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MAX_ROWS,
  MAX_EXPLICIT_ROWS,
  overflowWarning,
  probeSize,
  resolveBound,
  trimToBound,
} from './queryBounds';

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ i }));

describe('resolveBound', () => {
  it('supplies the default when the caller names no limit', () => {
    const b = resolveBound({});
    expect(b.limit).toBe(DEFAULT_MAX_ROWS);
    expect(b.defaulted).toBe(true);
    expect(b.unboundedReason).toBeNull();
  });

  it('keeps an explicit limit and does not mark it defaulted', () => {
    const b = resolveBound({ limit: 25 });
    expect(b.limit).toBe(25);
    expect(b.defaulted).toBe(false);
  });

  it('defaults the offset to zero', () => {
    expect(resolveBound({}).offset).toBe(0);
    expect(resolveBound({ offset: 40 }).offset).toBe(40);
  });

  // The bug this change was opened for: ApiClient.list computed
  // .range(offset, offset + (limit || 10) - 1), so an offset with no limit
  // silently paged by ten. A resolved bound makes that combination impossible.
  it('an offset with no limit gets the DEFAULT bound, never 10', () => {
    const b = resolveBound({ offset: 100 });
    expect(b.limit).toBe(DEFAULT_MAX_ROWS);
    expect(b.offset).toBe(100);
  });

  it('accepts unbounded with a reason', () => {
    const b = resolveBound({ unbounded: 'CSV export, the whole table is the point' });
    expect(b.limit).toBeNull();
    expect(b.unboundedReason).toBe('CSV export, the whole table is the point');
  });

  it('rejects unbounded without a real reason', () => {
    expect(() => resolveBound({ unbounded: '' })).toThrow(TypeError);
    expect(() => resolveBound({ unbounded: '   ' })).toThrow(TypeError);
    // A boolean is the flag-shaped mistake the string exists to prevent.
    expect(() => resolveBound({ unbounded: true as unknown as string })).toThrow(TypeError);
  });

  it('rejects limit and unbounded together, rather than picking one', () => {
    expect(() => resolveBound({ limit: 10, unbounded: 'export' })).toThrow(TypeError);
  });

  it('rejects a nonsense limit instead of coercing it', () => {
    expect(() => resolveBound({ limit: 0 })).toThrow(TypeError);
    expect(() => resolveBound({ limit: -5 })).toThrow(TypeError);
    expect(() => resolveBound({ limit: 1.5 })).toThrow(TypeError);
  });

  it('rejects a negative offset', () => {
    expect(() => resolveBound({ offset: -1 })).toThrow(TypeError);
  });

  it('refuses an explicit limit past the hard ceiling', () => {
    expect(() => resolveBound({ limit: MAX_EXPLICIT_ROWS + 1 })).toThrow(RangeError);
    expect(resolveBound({ limit: MAX_EXPLICIT_ROWS }).limit).toBe(MAX_EXPLICIT_ROWS);
  });
});

describe('probeSize', () => {
  it('asks for one row past the bound so a full page is detectable', () => {
    expect(probeSize(resolveBound({ limit: 50 }))).toBe(51);
    expect(probeSize(resolveBound({}))).toBe(DEFAULT_MAX_ROWS + 1);
  });

  it('asks for no bound at all when unbounded', () => {
    expect(probeSize(resolveBound({ unbounded: 'backfill' }))).toBeNull();
  });
});

describe('trimToBound', () => {
  it('trims the probe row off and reports hasMore', () => {
    const b = resolveBound({ limit: 10 });
    const r = trimToBound(rows(11), b);
    expect(r.rows).toHaveLength(10);
    expect(r.hasMore).toBe(true);
  });

  it('an exactly-full page is NOT hasMore', () => {
    // The whole reason for the +1 probe: 10 of 10 must not be misread as
    // "there are more", which would make every full page look truncated.
    const r = trimToBound(rows(10), resolveBound({ limit: 10 }));
    expect(r.rows).toHaveLength(10);
    expect(r.hasMore).toBe(false);
  });

  it('a short page is untouched', () => {
    const r = trimToBound(rows(3), resolveBound({ limit: 10 }));
    expect(r.rows).toHaveLength(3);
    expect(r.hasMore).toBe(false);
  });

  it('never trims an unbounded read', () => {
    const r = trimToBound(rows(5000), resolveBound({ unbounded: 'export' }));
    expect(r.rows).toHaveLength(5000);
    expect(r.hasMore).toBe(false);
  });
});

describe('overflowWarning', () => {
  it('warns when a DEFAULTED bound actually bit', () => {
    const msg = overflowWarning('donations', resolveBound({}), true);
    expect(msg).toContain('donations');
    expect(msg).toContain('WRONG');
  });

  it('stays silent when the caller asked for exactly what it got', () => {
    // A caller who requested 20 rows and filled them wanted that. Warning here
    // would make the signal noise, and noise is how a real warning gets ignored.
    expect(overflowWarning('donations', resolveBound({ limit: 20 }), true)).toBeNull();
  });

  it('stays silent when nothing overflowed', () => {
    expect(overflowWarning('donations', resolveBound({}), false)).toBeNull();
  });

  it('stays silent for an unbounded read', () => {
    expect(overflowWarning('donations', resolveBound({ unbounded: 'export' }), false)).toBeNull();
  });
});
