import { describe, expect, it } from 'vitest';
import type { CorporateCsrLiveDataset } from './corporateCsrLiveProjectionHelpers';
import { deriveImpactAndVettingCard } from './corporateCsrLiveProjectionsImpactVetting';

const emptyDs: CorporateCsrLiveDataset = {
  corporateName: 'Acme Corp',
  fiscalYear: 2026,
  policy: null,
  employees: [],
  matchRequests: [],
  payoutBatches: [],
  volunteerLogs: [],
  shiftHolds: [],
};

describe('corporateCsrLiveProjectionsImpactVetting', () => {
  it('returns "Not recorded" for unmeasured impact and vetting cards', () => {
    const keys = [
      'impact-proof-export',
      'corp-sdg-cause-mix',
      'corp-verified-outcomes',
      'corp-board-deck-brief',
      'verify-charity-standing',
      'corp-sanctions-ofac-guard',
      'corp-pending-nominations',
      'corp-holdback-exceptions',
    ];
    for (const key of keys) {
      const card = deriveImpactAndVettingCard(key, emptyDs, '2026-12-07T00:00:00Z');
      expect(card).not.toBeNull();
      expect(card?.isEmpty).toBe(true);
      expect(card?.headlineValue).toBe('Not recorded');
    }
    expect(deriveImpactAndVettingCard('unknown-key', emptyDs, '2026-12-07T00:00:00Z')).toBeNull();
  });

  it('computes partner outcomes and holdback exceptions when data is present', () => {
    const card = deriveImpactAndVettingCard(
      'corp-verified-outcomes',
      { ...emptyDs, partnerOutcomeCount: 1200, quarterlyOutcomeSeries: [200, 400, 600] },
      '2026-12-07T00:00:00Z',
    );
    expect(card?.isEmpty).toBe(false);
    expect(card?.headlineValue).toBe('1,200');
  });
});
