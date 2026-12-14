import { describe, expect, it } from 'vitest';
import { nextVersionNumber } from './nextVersionNumber';

/**
 * nextVersionNumber is pure and never throws: empty input returns 1, otherwise
 * max(version) + 1, ignoring non-finite and negative version values and any input
 * order.
 */

describe('nextVersionNumber', () => {
  it('returns 1 for an empty list', () => {
    expect(nextVersionNumber([])).toBe(1);
  });

  it('returns version + 1 for a single row', () => {
    expect(nextVersionNumber([{ version: 1 }])).toBe(2);
    expect(nextVersionNumber([{ version: 7 }])).toBe(8);
  });

  it('returns max + 1 for unordered rows', () => {
    expect(nextVersionNumber([{ version: 3 }, { version: 1 }, { version: 2 }])).toBe(4);
  });

  it('ignores non-finite version values', () => {
    expect(nextVersionNumber([{ version: Number.NaN }, { version: 2 }])).toBe(3);
    expect(nextVersionNumber([{ version: Number.POSITIVE_INFINITY }])).toBe(1);
  });

  it('ignores negative version values', () => {
    expect(nextVersionNumber([{ version: -5 }, { version: 1 }])).toBe(2);
    expect(nextVersionNumber([{ version: -1 }])).toBe(1);
  });

  it('handles duplicate versions by taking the max once', () => {
    expect(nextVersionNumber([{ version: 2 }, { version: 2 }])).toBe(3);
  });
});
