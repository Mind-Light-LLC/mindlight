import { describe, expect, it } from 'vitest';
import {
  BOARD_CATALOG_ENTRY,
  FOUNDATION_CATALOG_ENTRY,
  NONPROFIT_CATALOG_ENTRY,
} from './stakeholderCardKinds';

describe('stakeholderCardKinds', () => {
  it('exports Charities catalog rooms and re-exports Board and Foundation entries', () => {
    expect(NONPROFIT_CATALOG_ENTRY.kind).toBe('nonprofit');
    expect(BOARD_CATALOG_ENTRY.kind).toBe('board');
    expect(FOUNDATION_CATALOG_ENTRY.kind).toBe('foundation');
    const allRooms = [
      ...NONPROFIT_CATALOG_ENTRY.primaryRooms,
      ...NONPROFIT_CATALOG_ENTRY.moreRooms,
    ];
    for (const room of allRooms) {
      if (room.key !== 'settings') {
        expect(room.cards.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
