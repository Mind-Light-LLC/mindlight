import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { CORPORATE_MORE_SAMPLE_STENCILS } from './testOrgSampleStencilsCorporateMore';

describe('CORPORATE_MORE_SAMPLE_STENCILS', () => {
  it('matches catalog specs for all 14 secondary corporate cards', () => {
    const cards = [
      ...STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.corporate.moreRooms,
    ].flatMap((r) => r.cards);

    for (const [key, payload] of Object.entries(CORPORATE_MORE_SAMPLE_STENCILS)) {
      const card = cards.find((c) => c.key === key)!;
      const spec = resolveCardStencil(card);
      expect(payload.kind).toBe(spec.kind);
      if (spec.kind === 'chart' && payload.kind === 'chart') {
        expect(payload.plot.variant).toBe(spec.variant);
      }
    }
  });
});
