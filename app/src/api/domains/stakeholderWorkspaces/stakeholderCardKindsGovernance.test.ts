import { describe, expect, it } from 'vitest';
import { BOARD_CATALOG_ENTRY, FOUNDATION_CATALOG_ENTRY } from './stakeholderCardKindsGovernance';

describe('stakeholderCardKindsGovernance', () => {
  it('defines multi-card bento rooms for Board fiduciary oversight and re-exports Foundations', () => {
    expect(BOARD_CATALOG_ENTRY.kind).toBe('board');
    expect(FOUNDATION_CATALOG_ENTRY.kind).toBe('foundation');
    const rooms = [...BOARD_CATALOG_ENTRY.primaryRooms, ...BOARD_CATALOG_ENTRY.moreRooms];
    for (const room of rooms) {
      if (room.key !== 'settings') {
        expect(room.cards.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
