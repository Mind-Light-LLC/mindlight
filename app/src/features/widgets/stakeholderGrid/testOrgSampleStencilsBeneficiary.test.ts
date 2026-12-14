import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { SHARED_SAMPLE_STENCILS } from './testOrgSampleStencilBuilders';
import { BENEFICIARY_SAMPLE_STENCILS } from './testOrgSampleStencilsBeneficiary';

describe('BENEFICIARY_SAMPLE_STENCILS', () => {
  it('matches declared catalog stencil kind and chart variant for all 19 beneficiary placements', () => {
    const merged = { ...SHARED_SAMPLE_STENCILS, ...BENEFICIARY_SAMPLE_STENCILS };
    const cards = [
      ...STAKEHOLDER_CARD_CATALOG.beneficiary.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.beneficiary.moreRooms,
    ].flatMap((r) => r.cards);
    expect(cards).toHaveLength(19);

    for (const card of cards) {
      const payload = merged[card.key];
      expect(payload, `Missing beneficiary sample stencil for ${card.key}`).toBeDefined();
      const spec = resolveCardStencil(card);
      expect(payload.kind).toBe(spec.kind);
      if (spec.kind === 'chart' && payload.kind === 'chart') {
        expect(payload.plot.variant).toBe(spec.variant);
      }
    }
  });
});
