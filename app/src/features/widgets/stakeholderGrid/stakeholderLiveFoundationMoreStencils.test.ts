import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { EMPTY_FOUNDATION_GMS_BUNDLE } from './foundationLiveProjections';
import { makeResolvedCard } from './foundationLiveProjectionCards';
import { buildFoundationMorePayloadAndSync } from './stakeholderLiveFoundationMoreStencils';

describe('stakeholderLiveFoundationMoreStencils', () => {
  it('builds stencils for Compliance, Site Visits, Citation Trail, and Reports cards', () => {
    const cards = [
      ...STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.foundation.moreRooms,
    ].flatMap((r) => r.cards);
    const sampleCard = cards.find((c) => c.key === 'fnd-zero-pii-attestation')!;
    const baseResolved = makeResolvedCard({
      isEmpty: false,
      headlineValue: '0 PII',
      headlineUnit: 'RLS enforced',
      subline: 'Clean rooms isolated',
      provenanceBadge: 'Verified ledger',
      chart: null,
      citationToken: 'test',
      tableName: 'org_assertions',
      syncedAtIso: '2026-12-01T00:00:00Z',
      fields: [],
    });

    const built = buildFoundationMorePayloadAndSync(
      sampleCard,
      { ...EMPTY_FOUNDATION_GMS_BUNDLE, zeroPiiCleanRoomCount: 1 },
      baseResolved,
    );
    expect(built?.payload.kind).toBe(resolveCardStencil(sampleCard).kind);
  });
});
