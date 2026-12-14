import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { SHARED_SAMPLE_STENCILS } from './testOrgSampleStencilBuilders';
import { BOARD_SAMPLE_STENCILS } from './testOrgSampleStencilsBoard';

describe('BOARD_SAMPLE_STENCILS', () => {
  it('matches declared catalog stencil kind and chart variant for all 22 board placements', () => {
    const merged = { ...SHARED_SAMPLE_STENCILS, ...BOARD_SAMPLE_STENCILS };
    const cards = [
      ...STAKEHOLDER_CARD_CATALOG.board.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.board.moreRooms,
    ].flatMap((r) => r.cards);
    expect(cards).toHaveLength(22);

    for (const card of cards) {
      const payload = merged[card.key];
      expect(payload, `Missing board sample stencil for ${card.key}`).toBeDefined();
      const spec = resolveCardStencil(card);
      expect(payload.kind).toBe(spec.kind);
      if (spec.kind === 'chart' && payload.kind === 'chart') {
        expect(payload.plot.variant).toBe(spec.variant);
      }
    }
  });
});
