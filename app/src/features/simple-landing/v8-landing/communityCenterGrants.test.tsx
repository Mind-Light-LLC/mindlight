import { describe, expect, it } from 'vitest';
import { GRANTS_ROOM_SPEC } from './communityCenterGrants';

describe('communityCenterGrants', () => {
  it('defines GRANTS_ROOM_SPEC with stencil-backed grant cards', () => {
    expect(GRANTS_ROOM_SPEC.modules.length).toBeGreaterThan(0);
    expect(GRANTS_ROOM_SPEC.modules.every((m) => Boolean(m.stencil))).toBe(true);
  });
});
