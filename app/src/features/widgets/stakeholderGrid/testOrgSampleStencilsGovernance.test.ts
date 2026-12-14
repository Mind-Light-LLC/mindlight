import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { GOVERNANCE_SAMPLE_STENCILS } from './testOrgSampleStencilsGovernance';

describe('GOVERNANCE_SAMPLE_STENCILS', () => {
  it('covers all 49 governance placements across board (22) and foundation (27)', () => {
    const cards = [
      ...STAKEHOLDER_CARD_CATALOG.board.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.board.moreRooms,
      ...STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.foundation.moreRooms,
    ].flatMap((r) => r.cards);
    expect(cards).toHaveLength(49);

    for (const card of cards) {
      const payload = GOVERNANCE_SAMPLE_STENCILS[card.key];
      expect(payload, `Missing governance stencil for ${card.key}`).toBeDefined();
      const spec = resolveCardStencil(card);
      expect(payload.kind).toBe(spec.kind);
      if (spec.kind === 'chart' && payload.kind === 'chart') {
        expect(payload.plot.variant).toBe(spec.variant);
      }
    }
  });
});
