import { describe, expect, it } from 'vitest';
import { FINANCES_ROOM_SPEC } from './communityCenterFinances';

describe('communityCenterFinances', () => {
  it('defines FINANCES_ROOM_SPEC with non-empty cards', () => {
    expect(FINANCES_ROOM_SPEC.modules.length).toBeGreaterThan(0);
  });
});
