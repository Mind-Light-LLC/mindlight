import { describe, expect, it } from 'vitest';
import { FOUNDATION_CATALOG_ENTRY } from '@api/domains/stakeholderWorkspaces/stakeholderCardKindsFoundation';
import { EMPTY_FOUNDATION_GMS_BUNDLE } from './foundationLiveProjections';
import {
  deriveFoundationComplianceAndVisitCard,
  formatCompactUsd,
  formatShortDate,
} from './foundationLiveProjectionCards';

const ALL_CARDS = [
  ...FOUNDATION_CATALOG_ENTRY.primaryRooms,
  ...FOUNDATION_CATALOG_ENTRY.moreRooms,
].flatMap((r) => r.cards);

const findCard = (key: string) => {
  const match = ALL_CARDS.find((c) => c.key === key);
  if (!match) throw new Error(`Missing catalog card ${key}`);
  return match;
};

describe('foundationLiveProjectionCards', () => {
  it('formats compact USD and short dates and resolves unmeasured compliance and visit cards', () => {
    expect(formatCompactUsd(145_000_000)).toBe('$1.45M');
    expect(formatCompactUsd(33_000_000)).toBe('$330K');
    expect(formatCompactUsd(6_420_000)).toBe('$64,200');
    expect(formatShortDate('2027-01-14T18:00:00Z')).toBe('Jan 14');
    expect(formatShortDate(null)).toBe('Not recorded');

    const keys = [
      'grantee-standing',
      'fnd-990-currency-check',
      'fnd-expenditure-responsibility',
      'site-visit-notes',
      'fnd-upcoming-visit-docket',
      'fnd-grantee-clarifications',
    ];
    for (const key of keys) {
      const resolved = deriveFoundationComplianceAndVisitCard(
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
