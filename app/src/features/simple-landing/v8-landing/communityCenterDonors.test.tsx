import { describe, expect, it } from 'vitest';
import { DONORS_ROOM_SPEC } from './communityCenterDonors';

describe('communityCenterDonors', () => {
  it('defines DONORS_ROOM_SPEC with stencil-backed donor cards', () => {
    expect(DONORS_ROOM_SPEC.modules.length).toBeGreaterThan(0);
    expect(DONORS_ROOM_SPEC.modules.every((m) => Boolean(m.stencil))).toBe(true);
  });
});
