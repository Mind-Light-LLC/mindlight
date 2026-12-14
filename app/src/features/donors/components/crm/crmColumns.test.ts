import { describe, expect, it } from 'vitest';
import { DONOR_COLUMNS, DONOR_PAGE_SIZE, type DirectoryDonorRow } from './crmColumns';

describe('crmColumns', () => {
  it('defines Donor, Last gift, and Total given sort columns with page size 25', () => {
    expect(DONOR_PAGE_SIZE).toBe(25);
    expect(DONOR_COLUMNS.map((c) => c.key)).toEqual(['name', 'last', 'total']);

    const row: DirectoryDonorRow = {
      id: 'd-1',
      name: 'Ada Lovelace',
      totalGiven: 1250,
      lastGift: '2026-06-01T00:00:00Z',
      creditType: 'soft',
      creditReason: 'daf_advisor',
    };

    expect(DONOR_COLUMNS[0].sortValue(row)).toBe('Ada Lovelace');
    expect(DONOR_COLUMNS[1].sortValue(row)).toBeInstanceOf(Date);
    expect(DONOR_COLUMNS[2].sortValue(row)).toBe(1250);
  });
});
