import { describe, expect, it } from 'vitest';
import { FOUNDATION_CATALOG_ENTRY } from './stakeholderCardKindsFoundation';

describe('stakeholderCardKindsFoundation', () => {
  it('defines multi-card bento rooms for Foundations', () => {
    expect(FOUNDATION_CATALOG_ENTRY.kind).toBe('foundation');
    const rooms = [...FOUNDATION_CATALOG_ENTRY.primaryRooms, ...FOUNDATION_CATALOG_ENTRY.moreRooms];
    for (const room of rooms) {
      if (room.key !== 'settings') {
        expect(room.cards.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
