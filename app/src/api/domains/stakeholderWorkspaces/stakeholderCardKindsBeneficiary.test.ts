import { describe, expect, it } from 'vitest';
import { BENEFICIARY_CATALOG_ENTRY } from './stakeholderCardKindsBeneficiary';

describe('stakeholderCardKindsBeneficiary', () => {
  it('defines multi-card bento rooms for Mind Light Pass beneficiaries', () => {
    expect(BENEFICIARY_CATALOG_ENTRY.kind).toBe('beneficiary');
    const rooms = [
      ...BENEFICIARY_CATALOG_ENTRY.primaryRooms,
      ...BENEFICIARY_CATALOG_ENTRY.moreRooms,
    ];
    for (const room of rooms) {
      if (room.key !== 'settings') {
        expect(room.cards.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
