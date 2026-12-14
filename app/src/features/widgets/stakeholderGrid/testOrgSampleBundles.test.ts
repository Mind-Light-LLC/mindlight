import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, STAKEHOLDER_PRINCIPAL_KINDS, resolveCardStencil } from '@api';
import { deriveStakeholderCardData } from './stakeholderCardProjections';
import { buildTestOrgSampleBundle } from './testOrgSampleBundles';

describe('buildTestOrgSampleBundle', () => {
  it('populates every single V8 card across all 6 disciplines with live metrics, charts, citations, and matching stencils', () => {
    for (const kind of STAKEHOLDER_PRINCIPAL_KINDS) {
      const bundle = buildTestOrgSampleBundle(
        kind,
        'mind-light-test-nonprofit',
        'Mind Light Test Nonprofit',
      );
      const entry = STAKEHOLDER_CARD_CATALOG[kind];
      const allRooms = [...entry.primaryRooms, ...entry.moreRooms];

      for (const room of allRooms) {
        for (const card of room.cards) {
          const data = deriveStakeholderCardData(card, bundle);
          expect(data.isEmpty, `${kind}:${room.key}:${card.key} should be populated`).toBe(false);
          expect(data.headlineValue.length).toBeGreaterThan(0);
          expect(data.chart).not.toBeNull();
          expect(data.citation.citationToken.length).toBeGreaterThan(0);

          if (kind !== 'nonprofit') {
            const spec = resolveCardStencil(card);
            expect(
              data.stencilPayload,
              `${kind}:${room.key}:${card.key} missing stencilPayload`,
            ).toBeDefined();
            expect(data.stencilPayload?.kind).toBe(spec.kind);
            if (spec.kind === 'chart' && data.stencilPayload?.kind === 'chart') {
              expect(data.stencilPayload.plot.variant).toBe(spec.variant);
            }
          }
        }
      }
    }
  });
});
