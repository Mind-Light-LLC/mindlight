import { describe, expect, it } from 'vitest';
import {
  BENEFICIARY_CATALOG_ENTRY,
  CORPORATE_CATALOG_ENTRY,
  DONOR_CATALOG_ENTRY,
} from './stakeholderCardKindsPartners';

describe('stakeholderCardKindsPartners', () => {
  it('defines multi-card bento rooms for Donors and re-exports Corporate and Beneficiary catalogs', () => {
    expect(DONOR_CATALOG_ENTRY.kind).toBe('donor');
    expect(CORPORATE_CATALOG_ENTRY.kind).toBe('corporate');
    expect(BENEFICIARY_CATALOG_ENTRY.kind).toBe('beneficiary');
    const rooms = [...DONOR_CATALOG_ENTRY.primaryRooms, ...DONOR_CATALOG_ENTRY.moreRooms];
    for (const room of rooms) {
      if (room.key !== 'settings') {
        expect(room.cards.length).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
