import { describe, expect, it } from 'vitest';
import { FOUNDATION_CATALOG_ENTRY } from '@api/domains/stakeholderWorkspaces/stakeholderCardKindsFoundation';
import { EMPTY_FOUNDATION_GMS_BUNDLE } from './foundationLiveProjections';
import { deriveFoundationDrawdownCard } from './foundationLiveDrawdownCards';

const ALL_CARDS = [
  ...FOUNDATION_CATALOG_ENTRY.primaryRooms,
  ...FOUNDATION_CATALOG_ENTRY.moreRooms,
].flatMap((r) => r.cards);

const findCard = (key: string) => {
  const match = ALL_CARDS.find((c) => c.key === key);
  if (!match) throw new Error(`Missing catalog card ${key}`);
  return match;
};

describe('foundationLiveDrawdownCards', () => {
  it('returns "Not recorded" for unmeasured drawdown and grantee room cards', () => {
    const keys = [
      'grantee-room',
      'fnd-milestone-heatmap',
      'verify-drawdowns',
      'approve-tranche',
      'fnd-clause-variance-guard',
      'fnd-wire-disbursement-log',
    ];
    for (const key of keys) {
      const resolved = deriveFoundationDrawdownCard(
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
