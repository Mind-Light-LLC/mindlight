import { describe, expect, it } from 'vitest';
import { HOME_ROOM_SPEC } from './communityCenterHomeFinances';

describe('communityCenterHomeFinances', () => {
  it('defines HOME_ROOM_SPEC with non-empty cards', () => {
    expect(HOME_ROOM_SPEC.modules.length).toBeGreaterThan(0);
  });
});
