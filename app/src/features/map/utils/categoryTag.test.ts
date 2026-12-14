import { describe, expect, it } from 'vitest';
import { getDiscoveryCategoryTag } from './categoryTag';

describe('getDiscoveryCategoryTag', () => {
  it('returns ORG for unknown categories', () => {
    expect(getDiscoveryCategoryTag(undefined)).toBe('ORG');
  });
});
