import { describe, expect, it } from 'vitest';
import { findStakeholderRoom, resolveCardStencil } from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';

describe('stakeholderLiveStencilEnricher', () => {
  it('enriches shared/fallback live cards including board-financials vs grantee-room and people role-only byStatus', () => {
    const boardFinCard = findStakeholderRoom('board', 'fiduciary')!.cards.find(
      (c) => c.key === 'board-financials',
    )!;
    const granteeRoomCard = findStakeholderRoom('foundation', 'grantees')!.cards.find(
      (c) => c.key === 'grantee-room',
    )!;
    const peopleCard = findStakeholderRoom('corporate', 'settings')!.cards.find(
      (c) => c.key === 'people',
    )!;
    const customCard = findStakeholderRoom('foundation', 'home')!.cards.find(
      (c) => c.key === 'custom-workspaces',
    )!;

    const bundle = {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      granteeProjection: {
        foundation_principal_id: 'fnd-1',
        nonprofit_id: 'np-1',
        grant_id: 'g-1',
        granted_scopes: ['financials:summary'],
        grant_expires_at: null,
        assertions: [],
        financial_summary: {
          nonprofit_id: 'np-1',
          nonprofit_name: 'Oak Street Services',
          ein: '94-1234567',
          fiscal_year: 2026,
          annual_revenue: 900_000,
          annual_expenses: 800_000,
          net_assets: 300_000,
          restricted_funds_cents: 10_000_000,
          unrestricted_funds_cents: 20_000_000,
          active_fund_count: 2,
        },
        projected_at: '2026-12-01T00:00:00Z',
      },
      memberships: [
        {
          id: 'm-1',
          principalId: 'p-1',
          userId: 'u-1',
          roleTier: 'owner' as const,
          title: 'Lead Steward',
          isDefault: true,
          status: 'active' as const,
          createdAt: '2026-12-01T00:00:00Z',
          principal: {
            id: 'p-1',
            principalKind: 'corporate' as const,
            displayName: 'Maya Lin',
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

    const boardFin = deriveStakeholderCardData(boardFinCard, bundle);
    expect(boardFin.stencilPayload?.kind).toBe('chart');
    if (boardFin.stencilPayload?.kind === 'chart') {
      expect(boardFin.stencilPayload.plot.variant).toBe('donut');
    }

    const granteeRoom = deriveStakeholderCardData(granteeRoomCard, bundle);
    expect(granteeRoom.stencilPayload?.kind).toBe(resolveCardStencil(granteeRoomCard).kind);

    const peopleData = deriveStakeholderCardData(peopleCard, bundle);
    expect(peopleData.stencilPayload?.kind).toBe('roster');
    if (peopleData.stencilPayload?.kind === 'roster') {
      expect(JSON.stringify(peopleData.stencilPayload.byStatus)).not.toContain('Maya Lin');
    }

    const customData = deriveStakeholderCardData(customCard, bundle);
    expect(customData.stencilPayload?.kind).toBe('setup');
    expect(customData.citation.syncedAtIso).toBe('2026-12-02T00:00:00Z');
  });
});
