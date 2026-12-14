import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { derivePartnerOrStoreCardData } from './stakeholderCardPartnerProjections';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import { adaptStakeholderCardToStencil, stencilViewForSpan } from './stakeholderStencilAdapter';

describe('stakeholderCardPartnerProjections', () => {
  it('projects Mind Light Pass allowance balances and active bilateral rooms', () => {
    const passCard = STAKEHOLDER_CARD_CATALOG.beneficiary.primaryRooms[0].cards.find(
      (c) => c.key === 'pass-balance',
    )!;
    const projected = derivePartnerOrStoreCardData(
      passCard,
      {
        ...EMPTY_STAKEHOLDER_BUNDLE,
        passAllowances: [
          {
            id: 'pass-1',
            beneficiary_principal_id: 'ben-1',
            sponsoring_nonprofit_id: 'np-1',
            tenant_id: 'np-1',
            program_label: 'Grocery Stipend',
            allowed_mcc_categories: ['grocery'],
            allowance_cents: 15000,
            remaining_cents: 12000,
            pass_status: 'active',
            expires_at: null,
            zero_pii_attestation: true,
            created_at: '2026-12-05T00:00:00Z',
            updated_at: '2026-12-05T00:00:00Z',
            deleted_at: null,
          },
        ],
      },
      '2026-12-06T00:00:00Z',
    );
    expect(projected?.headlineValue).toBe('$120');
    expect(projected?.citation.tableName).toBe('beneficiary_pass_allowances');
  });

  it('enriches pass-balance, connections, people, and custom-workspaces with matching stencils and redacts people in summary', () => {
    const passCard = STAKEHOLDER_CARD_CATALOG.beneficiary.primaryRooms[0].cards.find(
      (c) => c.key === 'pass-balance',
    )!;
    const peopleCard = STAKEHOLDER_CARD_CATALOG.corporate.moreRooms[0].cards.find(
      (c) => c.key === 'people',
    )!;
    const connCard = STAKEHOLDER_CARD_CATALOG.donor.primaryRooms[0].cards.find(
      (c) => c.key === 'connections',
    )!;
    const customCard = STAKEHOLDER_CARD_CATALOG.donor.primaryRooms[0].cards.find(
      (c) => c.key === 'custom-workspaces',
    )!;

    const bundle = {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      passAllowances: [
        {
          id: 'pass-1',
          beneficiary_principal_id: 'ben-1',
          sponsoring_nonprofit_id: 'np-1',
          tenant_id: 'np-1',
          program_label: 'Grocery Stipend',
          allowed_mcc_categories: ['grocery'],
          allowance_cents: 15000,
          remaining_cents: 12000,
          pass_status: 'active' as const,
          expires_at: null,
          zero_pii_attestation: true,
          created_at: '2026-12-05T00:00:00Z',
          updated_at: '2026-12-05T00:00:00Z',
          deleted_at: null,
        },
      ],
      bilateralGrants: [
        {
          id: 'g-1',
          grantorNonprofitId: 'np-1',
          granteePrincipalId: 'p-1',
          relationshipKind: 'donor_stewardship' as const,
          grantedScopes: ['giving.summary'],
          status: 'active' as const,
          expiresAt: null,
          createdBy: null,
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
      memberships: [
        {
          id: 'm-1',
          principalId: 'p-1',
          userId: 'u-1',
          roleTier: 'owner' as const,
          title: 'Steward',
          isDefault: true,
          status: 'active' as const,
          createdAt: '2026-12-01T00:00:00Z',
          principal: {
            id: 'p-1',
            principalKind: 'corporate' as const,
            displayName: 'Alex Rivera',
            slug: 'corp',
            linkedNonprofitId: null,
            ein: null,
            domain: null,
            metadata: {},
            createdBy: null,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z',
          },
        },
      ],
      customWorkspaces: [
        {
          id: 'cw-1',
          workspaceScopeId: 's-1',
          scopeKind: 'nonprofit' as const,
          slug: 'q4',
          label: 'Q4 Pack',
          iconName: 'Sparkles' as const,
          colorId: 'gold' as const,
          sourceMode: 'describe' as const,
          schemaColumns: [],
          provenanceSummary: '2 cards',
          sortOrder: 0,
          createdBy: 'u-1',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-02T00:00:00Z',
        },
      ],
    };

    const passData = deriveStakeholderCardData(passCard, bundle);
    expect(passData.stencilPayload?.kind).toBe('chart');
    expect(deriveStakeholderCardData(connCard, bundle).stencilPayload?.kind).toBe('roster');
    expect(deriveStakeholderCardData(customCard, bundle).stencilPayload?.kind).toBe('setup');

    const peopleData = deriveStakeholderCardData(peopleCard, bundle);
    expect(peopleData.stencilPayload?.kind).toBe('roster');
    const summaryAdapted = adaptStakeholderCardToStencil(
      peopleCard,
      peopleData,
      stencilViewForSpan('2x1', 'summary'),
    );
    expect(summaryAdapted.kind).toBe('roster');
    if (summaryAdapted.kind === 'roster') {
      expect(summaryAdapted.model.members).toEqual([]);
      expect(JSON.stringify(summaryAdapted.model.byStatus)).not.toContain('Alex Rivera');
    }
  });
});
