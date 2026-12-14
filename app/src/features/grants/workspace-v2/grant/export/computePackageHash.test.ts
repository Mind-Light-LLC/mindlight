import { describe, expect, it } from 'vitest';
import { computePackageHash, shortPackageHash } from './computePackageHash';

/**
 * computePackageHash is a pure, deterministic, order-insensitive hash of the
 * answers snapshot. These tests pin determinism, order-insensitivity, the shared
 * empty / malformed sentinel, that it never throws, and short-hash stability.
 */

describe('computePackageHash', () => {
  it('is deterministic: same content yields the same hash', () => {
    const answers = { need: { content: 'We serve families', word_count: 3 } };
    expect(computePackageHash(answers)).toBe(computePackageHash(answers));
    expect(computePackageHash(answers)).toBe(
      computePackageHash({ need: { content: 'We serve families', word_count: 3 } }),
    );
  });

  it('is order-insensitive: reordered object keys hash equal', () => {
    const a = { alpha: 1, beta: 2, gamma: { x: 1, y: 2 } };
    const b = { gamma: { y: 2, x: 1 }, beta: 2, alpha: 1 };
    expect(computePackageHash(a)).toBe(computePackageHash(b));
  });

  it('preserves array order (reordered arrays hash differently)', () => {
    expect(computePackageHash({ list: [1, 2, 3] })).not.toBe(
      computePackageHash({ list: [3, 2, 1] }),
    );
  });

  it('null and {} yield the same sentinel hash', () => {
    expect(computePackageHash(null)).toBe(computePackageHash({}));
  });

  it('a primitive input hashes to the same sentinel as empty', () => {
    expect(computePackageHash(42)).toBe(computePackageHash(null));
    expect(computePackageHash('text')).toBe(computePackageHash(null));
    expect(computePackageHash(undefined)).toBe(computePackageHash(null));
  });

  it('distinguishes different content', () => {
    expect(computePackageHash({ a: 1 })).not.toBe(computePackageHash({ a: 2 }));
  });

  it('never throws on malformed or cyclic input', () => {
    const cyclic: Record<string, unknown> = { self: null };
    cyclic.self = cyclic;
    expect(() => computePackageHash(cyclic)).not.toThrow();
    expect(() => computePackageHash([1, { nested: [2, 3] }])).not.toThrow();
    expect(() => computePackageHash(NaN)).not.toThrow();
    expect(() => computePackageHash(() => undefined)).not.toThrow();
    expect(typeof computePackageHash(cyclic)).toBe('string');
  });

  it('returns a fixed-width 8-char hex string', () => {
    expect(computePackageHash({ a: 1 })).toMatch(/^[0-9a-f]{8}$/);
    expect(computePackageHash(null)).toMatch(/^[0-9a-f]{8}$/);
  });

  it('short hash is stable and derived from the full hash', () => {
    const full = computePackageHash({ a: 1 });
    expect(shortPackageHash(full)).toBe(full.slice(0, 12));
    expect(shortPackageHash(full)).toBe(shortPackageHash(full));
  });
});
