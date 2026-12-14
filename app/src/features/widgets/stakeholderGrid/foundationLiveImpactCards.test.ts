import { describe, expect, it } from 'vitest';
import { FOUNDATION_CATALOG_ENTRY } from '@api/domains/stakeholderWorkspaces/stakeholderCardKindsFoundation';
import { EMPTY_FOUNDATION_GMS_BUNDLE } from './foundationLiveProjections';
import { deriveFoundationImpactAndReportCard } from './foundationLiveImpactCards';

const ALL_CARDS = [
  ...FOUNDATION_CATALOG_ENTRY.primaryRooms,
  ...FOUNDATION_CATALOG_ENTRY.moreRooms,
].flatMap((r) => r.cards);

const findCard = (key: string) => {
  const match = ALL_CARDS.find((c) => c.key === key);
  if (!match) throw new Error(`Missing catalog card ${key}`);
  return match;
};

describe('foundationLiveImpactCards', () => {
  it('returns "Not recorded" for unmeasured citation, impact, and report cards', () => {
    const keys = [
      'inspect-citations',
      'fnd-zero-pii-attestation',
      'fnd-outcome-cost-efficiency',
      'fnd-board-docket-pack',
      'fnd-990pf-payout-schedule',
      'needs-you',
    ];
    for (const key of keys) {
      const resolved = deriveFoundationImpactAndReportCard(
        findCard(key),
        EMPTY_FOUNDATION_GMS_BUNDLE,
        '2026-12-07T12:00:00Z',
      );
      expect(resolved).not.toBeNull();
      expect(resolved?.isEmpty).toBe(true);
      expect(resolved?.headlineValue).toBe('Not recorded');
    }
  });
});
