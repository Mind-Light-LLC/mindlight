import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { EMPTY_FOUNDATION_GMS_BUNDLE } from './foundationLiveProjections';
import {
  EMPTY_STAKEHOLDER_BUNDLE,
  deriveStakeholderCardData,
  resolvePlainProvenanceLabel,
  type StakeholderCardResolvedData,
} from './stakeholderCardProjections';

const SAMPLE_PREVIEW_CARD: StakeholderCardResolvedData = {
  isEmpty: false,
  headlineValue: '$99K',
  headlineUnit: 'sample',
  subline: 'Preview sample metric',
  provenanceBadge: 'Workspace record',
  chart: null,
  citation: {
    citationToken: 'preview:sample',
    tableName: 'Preview',
    syncedAtIso: '2026-12-07T00:00:00Z',
    fields: [],
  },
  stagedShiftHold: null,
  activePassAllowance: null,
};

describe('stakeholderCardProjections', () => {
  it('derives empty-door and CSR pool card data with plain-English provenance', () => {
    const csrCard = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms[0].cards[0];
    expect(resolvePlainProvenanceLabel(csrCard).length).toBeGreaterThan(0);

    const empty = deriveStakeholderCardData(csrCard, EMPTY_STAKEHOLDER_BUNDLE);
    expect(empty.isEmpty).toBe(true);
  });

  it('routes foundation cards through deriveFoundationLiveCardData before preview/empty fallbacks', () => {
    const portfolioCard = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[0].cards.find(
      (c) => c.key === 'portfolio-overview',
    );
    expect(portfolioCard).toBeDefined();
    if (!portfolioCard) return;

    const live = deriveStakeholderCardData(portfolioCard, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      principalKind: 'foundation',
      previewMetrics: { 'portfolio-overview': SAMPLE_PREVIEW_CARD },
      foundationGms: {
        ...EMPTY_FOUNDATION_GMS_BUNDLE,
        awards: [
          {
            id: 'award-1',
            foundation_principal_id: 'fnd-1',
            nonprofit_id: 'np-1',
            rfp_id: null,
            submission_id: null,
            advised_fund_id: null,
            tenant_id: 'fnd-1',
            award_number: 'PHF-2026-01',
            award_title: 'Oakland Pantry Grant',
            award_amount_cents: 120_000_000,
            disbursed_cents: 60_000_000,
            restriction_type: 'program_restricted',
            grant_start_date: '2026-01-01',
            grant_end_date: '2026-12-31',
            status: 'active',
            agreement_signed_at: '2026-01-15T00:00:00Z',
            approved_by: 'u-1',
            accepted_by: 'u-2',
            reporting_requirements: [],
            source_system: 'mindlight',
            source_record_id: null,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-11-20T00:00:00Z',
            deleted_at: null,
          },
        ],
      },
    });
    expect(live.isEmpty).toBe(false);
    expect(live.headlineValue).toBe('$1.20M');
    expect(live.headlineUnit).toBe('1 grantee');

    const fallbackToSample = deriveStakeholderCardData(portfolioCard, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      principalKind: 'foundation',
      foundationGms: EMPTY_FOUNDATION_GMS_BUNDLE,
      previewMetrics: { 'portfolio-overview': SAMPLE_PREVIEW_CARD },
    });
    expect(fallbackToSample.headlineValue).toBe('$99K');

    const fallbackToEmpty = deriveStakeholderCardData(portfolioCard, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      principalKind: 'foundation',
      foundationGms: EMPTY_FOUNDATION_GMS_BUNDLE,
    });
    expect(fallbackToEmpty.isEmpty).toBe(true);
  });

  it('routes corporate cards through deriveCorporateCsrLiveCardData before preview/empty fallbacks', () => {
    const participationCard = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms[0].cards.find(
      (c) => c.key === 'corp-participation-rate',
    );
    expect(participationCard).toBeDefined();
    if (!participationCard) return;

    const live = deriveStakeholderCardData(participationCard, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      principalKind: 'corporate',
      previewMetrics: { 'corp-participation-rate': SAMPLE_PREVIEW_CARD },
      corporateCsr: {
        corporateName: 'Acme Cloud',
        fiscalYear: 2026,
        policy: null,
        employees: [
          {
            id: 'emp-1',
            corporate_principal_id: 'corp-1',
            tenant_id: 'corp-1',
            employee_email: 'maya@acme.org',
            display_name: 'Maya Lin',
            department: 'Engineering',
            annual_match_cap_cents: 500_000,
            matched_ytd_cents: 250_000,
            vto_allowance_hours: 16,
            vto_used_hours: 8,
            is_active: true,
            slack_user_id: 'U1',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
            deleted_at: null,
          },
        ],
        matchRequests: [],
        payoutBatches: [],
        volunteerLogs: [],
        shiftHolds: [],
      },
    });
    expect(live.isEmpty).toBe(false);
    expect(live.headlineValue).toBe('100.0%');
    expect(live.headlineUnit).toBe('1 employees');

    const emptyFallback = deriveStakeholderCardData(participationCard, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      principalKind: 'corporate',
      corporateCsr: {
        corporateName: 'Acme Cloud',
        fiscalYear: 2026,
        policy: null,
        employees: [],
        matchRequests: [],
        payoutBatches: [],
        volunteerLogs: [],
        shiftHolds: [],
      },
    });
    expect(emptyFallback.isEmpty).toBe(true);
  });

  it('distinguishes not-connected from empty and emits distinct stencils for board-financials vs grantee-room', () => {
    const slackCard = STAKEHOLDER_CARD_CATALOG.corporate.moreRooms[0].cards.find(
      (c) => c.key === 'corp-slack-bot-feed',
    )!;
    const slackEmpty = deriveStakeholderCardData(slackCard, EMPTY_STAKEHOLDER_BUNDLE);
    expect(slackEmpty.cardState).toBe('not-connected');
    expect(slackEmpty.notConnectedSource).toBe('Slack workspace integration');

    const boardFinCard = STAKEHOLDER_CARD_CATALOG.board.primaryRooms[1].cards.find(
      (c) => c.key === 'board-financials',
    )!;
    const granteeRoomCard = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[2].cards.find(
      (c) => c.key === 'grantee-room',
    )!;
    const roomBundle = {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      granteeProjection: {
        foundation_principal_id: 'fnd-1',
        nonprofit_id: 'np-1',
        grant_id: 'gr-1',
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
    };
    const boardFin = deriveStakeholderCardData(boardFinCard, roomBundle);
    const granteeRoom = deriveStakeholderCardData(granteeRoomCard, roomBundle);
    expect(boardFin.stencilPayload?.kind).toBe('chart');
    if (boardFin.stencilPayload?.kind === 'chart') {
      expect(boardFin.stencilPayload.plot.variant).toBe('donut');
    }
    expect(granteeRoom.stencilPayload?.kind).toBe('roster');
  });

  it('preserves live not-connected postures when bilateralGrants exist and propagates partnerOutcomesUpdatedAt', () => {
    const grant = {
      id: 'grant-1',
      grantorNonprofitId: 'np-1',
      granteePrincipalId: 'fnd-1',
      relationshipKind: 'foundation_grantee_room' as const,
      grantedScopes: ['financials:summary'],
      status: 'active' as const,
      createdBy: null,
      createdAt: '2026-10-15T00:00:00Z',
      expiresAt: null,
    };

    const granteeRoomCard = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[2].cards.find(
      (c) => c.key === 'grantee-room',
    )!;
    const granteeNotConnected = deriveStakeholderCardData(granteeRoomCard, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      principalKind: 'foundation',
      bilateralGrants: [grant],
      foundationGms: {
        ...EMPTY_FOUNDATION_GMS_BUNDLE,
        awards: [
          {
            id: 'award-1',
            foundation_principal_id: 'fnd-1',
            nonprofit_id: 'np-1',
            rfp_id: null,
            submission_id: null,
            advised_fund_id: null,
            tenant_id: 'fnd-1',
            award_number: 'PHF-01',
            award_title: 'Oakland Pantry Grant',
            award_amount_cents: 120_000_000,
            disbursed_cents: 60_000_000,
            restriction_type: 'program_restricted',
            grant_start_date: '2026-01-01',
            grant_end_date: '2026-12-31',
            status: 'active',
            agreement_signed_at: '2026-01-15T00:00:00Z',
            approved_by: 'u-1',
            accepted_by: 'u-2',
            reporting_requirements: [],
            source_system: 'mindlight',
            source_record_id: null,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-11-20T00:00:00Z',
            deleted_at: null,
          },
        ],
        granteeProjections: [],
      },
    });
    expect(granteeNotConnected.cardState).toBe('not-connected');
    expect(granteeNotConnected.notConnectedSource).toBe('Connected grantee rooms');

    const outcomesCard = [
      ...STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.corporate.moreRooms,
    ]
      .flatMap((r) => r.cards)
      .find((c) => c.key === 'corp-verified-outcomes')!;
    const outcomesNotConnected = deriveStakeholderCardData(outcomesCard, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      principalKind: 'corporate',
      bilateralGrants: [grant],
      corporateCsr: {
        corporateName: 'Acme Cloud',
        fiscalYear: 2026,
        policy: null,
        employees: [],
        matchRequests: [],
        payoutBatches: [],
        volunteerLogs: [],
        shiftHolds: [],
        partnerOutcomeCount: 0,
      },
    });
    expect(outcomesNotConnected.cardState).toBe('not-connected');
    expect(outcomesNotConnected.notConnectedSource).toBe('Connected charity outcome stream');

    const outcomesWithGrantSync = deriveStakeholderCardData(outcomesCard, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      principalKind: 'corporate',
      bilateralGrants: [grant],
      corporateCsr: {
        corporateName: 'Acme Cloud',
        fiscalYear: 2026,
        policy: null,
        employees: [],
        matchRequests: [],
        payoutBatches: [],
        volunteerLogs: [],
        shiftHolds: [],
        partnerOutcomeCount: 100,
      },
    });
    expect(outcomesWithGrantSync.isEmpty).toBe(false);
    expect(outcomesWithGrantSync.citation.syncedAtIso).toBe('2026-10-15T00:00:00Z');
  });
});
