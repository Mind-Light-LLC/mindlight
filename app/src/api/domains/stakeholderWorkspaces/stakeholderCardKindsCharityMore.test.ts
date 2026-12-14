import { describe, expect, it } from 'vitest';
import { CHARITY_MORE_ROOMS } from './stakeholderCardKindsCharityMore';

describe('stakeholderCardKindsCharityMore', () => {
  it('defines multi-card bento rooms for Events, Compliance, and Team', () => {
    expect(CHARITY_MORE_ROOMS).toHaveLength(3);
    for (const room of CHARITY_MORE_ROOMS) {
      expect(room.cards).toHaveLength(4);
    }
  });
});
