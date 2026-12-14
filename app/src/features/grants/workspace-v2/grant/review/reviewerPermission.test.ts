import { describe, it, expect } from 'vitest';
import { canSignOff } from './reviewerPermission';

describe('canSignOff', () => {
  it('allows a leadership member', () => {
    expect(canSignOff(true)).toBe(true);
  });

  it('denies a non-leadership member', () => {
    expect(canSignOff(false)).toBe(false);
  });
});
