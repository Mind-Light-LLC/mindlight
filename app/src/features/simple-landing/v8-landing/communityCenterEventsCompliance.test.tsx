import { describe, expect, it } from 'vitest';
import { COMPLIANCE_ROOM_SPEC, EVENTS_ROOM_SPEC } from './communityCenterEventsCompliance';

describe('communityCenterEventsCompliance', () => {
  it('defines EVENTS_ROOM_SPEC and COMPLIANCE_ROOM_SPEC with non-empty cards', () => {
    expect(EVENTS_ROOM_SPEC.modules.length).toBeGreaterThan(0);
    expect(COMPLIANCE_ROOM_SPEC.modules.length).toBeGreaterThan(0);
  });
});
