import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { FOUNDATION_MORE_SAMPLE_STENCILS } from './testOrgSampleStencilsFoundationMore';

describe('FOUNDATION_MORE_SAMPLE_STENCILS', () => {
  it('matches catalog stencil kinds and chart variants for foundation extra cards', () => {
    const allFoundationCards = [
      ...STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.foundation.moreRooms,
    ].flatMap((r) => r.cards);

    for (const [key, payload] of Object.entries(FOUNDATION_MORE_SAMPLE_STENCILS)) {
      const def = allFoundationCards.find((c) => c.key === key);
      expect(def, `Unknown foundation card key ${key}`).toBeDefined();
      const spec = resolveCardStencil(def!);
      expect(payload.kind).toBe(spec.kind);
      if (spec.kind === 'chart' && payload.kind === 'chart') {
        expect(payload.plot.variant).toBe(spec.variant);
      }
    }
    expect(Object.keys(FOUNDATION_MORE_SAMPLE_STENCILS)).toHaveLength(7);
  });
});
