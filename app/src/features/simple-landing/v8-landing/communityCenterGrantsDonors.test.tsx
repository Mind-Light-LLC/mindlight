import { describe, expect, it } from 'vitest';
import { DONORS_ROOM_SPEC, GRANTS_ROOM_SPEC } from './communityCenterGrantsDonors';

describe('communityCenterGrantsDonors', () => {
  it('defines GRANTS_ROOM_SPEC and DONORS_ROOM_SPEC with non-empty cards', () => {
    expect(GRANTS_ROOM_SPEC.modules.length).toBeGreaterThan(0);
    expect(DONORS_ROOM_SPEC.modules.length).toBeGreaterThan(0);
  });
});
