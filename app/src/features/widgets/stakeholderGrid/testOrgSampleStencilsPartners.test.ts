import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { SHARED_SAMPLE_STENCILS } from './testOrgSampleStencilBuilders';
import { PARTNERS_SAMPLE_STENCILS } from './testOrgSampleStencilsPartners';

describe('PARTNERS_SAMPLE_STENCILS', () => {
  it('covers all 69 partner placements across corporate (31), donor (19), and beneficiary (19)', () => {
    const merged = { ...SHARED_SAMPLE_STENCILS, ...PARTNERS_SAMPLE_STENCILS };
    const cards = [
      ...STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.corporate.moreRooms,
      ...STAKEHOLDER_CARD_CATALOG.donor.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.donor.moreRooms,
      ...STAKEHOLDER_CARD_CATALOG.beneficiary.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.beneficiary.moreRooms,
    ].flatMap((r) => r.cards);
    expect(cards).toHaveLength(69);

    for (const card of cards) {
      const payload = merged[card.key];
      expect(payload, `Missing partner stencil for ${card.key}`).toBeDefined();
      const spec = resolveCardStencil(card);
      expect(payload.kind).toBe(spec.kind);
      if (spec.kind === 'chart' && payload.kind === 'chart') {
        expect(payload.plot.variant).toBe(spec.variant);
      }
    }
  });
});
