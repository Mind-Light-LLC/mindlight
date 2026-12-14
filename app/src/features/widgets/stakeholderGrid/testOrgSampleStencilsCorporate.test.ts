import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { SHARED_SAMPLE_STENCILS } from './testOrgSampleStencilBuilders';
import { CORPORATE_SAMPLE_STENCILS } from './testOrgSampleStencilsCorporate';

describe('CORPORATE_SAMPLE_STENCILS', () => {
  it('matches declared catalog stencil kind and chart variant for all 31 corporate placements', () => {
    const merged = { ...SHARED_SAMPLE_STENCILS, ...CORPORATE_SAMPLE_STENCILS };
    const cards = [
      ...STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.corporate.moreRooms,
    ].flatMap((r) => r.cards);
    expect(cards).toHaveLength(31);

    for (const card of cards) {
      const payload = merged[card.key];
      expect(payload, `Missing corporate sample stencil for ${card.key}`).toBeDefined();
      const spec = resolveCardStencil(card);
      expect(payload.kind).toBe(spec.kind);
      if (spec.kind === 'chart' && payload.kind === 'chart') {
        expect(payload.plot.variant).toBe(spec.variant);
      }
    }
  });
});
