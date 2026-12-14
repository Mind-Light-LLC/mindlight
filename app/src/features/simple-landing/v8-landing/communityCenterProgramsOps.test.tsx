import { describe, expect, it } from 'vitest';
import { PROGRAMS_ROOM_SPEC } from './communityCenterProgramsOps';

describe('communityCenterProgramsOps', () => {
  it('defines PROGRAMS_ROOM_SPEC with non-empty cards', () => {
    expect(PROGRAMS_ROOM_SPEC.modules.length).toBeGreaterThan(0);
  });
});
