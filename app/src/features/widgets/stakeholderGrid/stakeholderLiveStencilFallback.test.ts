import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import { buildExtraFallbackStencil } from './stakeholderLiveStencilFallback';

describe('buildExtraFallbackStencil', () => {
  const allCards = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms
    .concat(STAKEHOLDER_CARD_CATALOG.corporate.moreRooms)
    .flatMap((r) => r.cards);
  const peopleCard = allCards.find((c) => c.key === 'people')!;
  const customCard = allCards.find((c) => c.key === 'custom-workspaces')!;
  const otherCard = allCards.find((c) => c.key === 'csr-pool')!;

  it('builds roster and setup fallback stencils from live memberships and custom workspaces', () => {
    const resolved = deriveStakeholderCardData(peopleCard, EMPTY_STAKEHOLDER_BUNDLE);
    expect(buildExtraFallbackStencil(peopleCard, EMPTY_STAKEHOLDER_BUNDLE, resolved)).toBeNull();
    expect(buildExtraFallbackStencil(customCard, EMPTY_STAKEHOLDER_BUNDLE, resolved)).toBeNull();
    expect(buildExtraFallbackStencil(otherCard, EMPTY_STAKEHOLDER_BUNDLE, resolved)).toBeNull();

    const peopleResult = buildExtraFallbackStencil(
      peopleCard,
      {
        ...EMPTY_STAKEHOLDER_BUNDLE,
        memberships: [
          {
            id: 'm-1',
            principalId: 'p-1',
            userId: 'u-1',
            roleTier: 'owner',
            title: 'CSR Lead',
            isActive: true,
            createdAt: '2026-12-08T00:00:00.000Z',
          },
        ],
      },
      resolved,
    );
    expect(peopleResult?.payload).toMatchObject({ kind: 'roster', total: 1, unit: 'seat' });

    const customResult = buildExtraFallbackStencil(
      customCard,
      {
        ...EMPTY_STAKEHOLDER_BUNDLE,
        customWorkspaces: [
          {
            id: 'cw-1',
            workspaceScopeId: 'corp-1',
            scopeKind: 'corporate',
            slug: 'grants-track',
            label: 'Grants Track',
            iconName: 'Layers',
            colorId: 'emerald',
            sourceMode: 'blank',
            schemaColumns: [],
            provenanceSummary: 'Scoped custom room',
            sortOrder: 0,
            createdBy: 'u-1',
            createdAt: '2026-12-07T00:00:00.000Z',
            updatedAt: '2026-12-08T01:00:00.000Z',
          },
        ],
      },
      deriveStakeholderCardData(customCard, EMPTY_STAKEHOLDER_BUNDLE),
    );
    expect(customResult?.payload).toMatchObject({ kind: 'setup', title: 'Grants Track' });
  });
});
