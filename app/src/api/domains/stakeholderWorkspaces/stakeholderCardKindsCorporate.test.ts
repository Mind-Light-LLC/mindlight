import { describe, expect, it } from 'vitest';
import { CORPORATE_CATALOG_ENTRY } from './stakeholderCardKindsCorporate';

describe('CORPORATE_CATALOG_ENTRY', () => {
  it('defines multi-card 4-column bento layouts across all 7 corporate CSR rooms', () => {
    const contentRooms = [
      ...CORPORATE_CATALOG_ENTRY.primaryRooms,
      CORPORATE_CATALOG_ENTRY.moreRooms[0],
    ];
    expect(contentRooms).toHaveLength(7);
    for (const rm of contentRooms) {
      expect(rm.cards.length, `room ${rm.key} should have >= 4 cards`).toBeGreaterThanOrEqual(4);
    }
  });
});
