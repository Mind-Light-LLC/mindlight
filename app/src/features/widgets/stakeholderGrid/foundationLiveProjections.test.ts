import { describe, expect, it } from 'vitest';
import { FOUNDATION_CATALOG_ENTRY } from '@api/domains/stakeholderWorkspaces/stakeholderCardKindsFoundation';
import { resolveCardStencil } from '@api';
import {
  EMPTY_FOUNDATION_GMS_BUNDLE,
  FOUNDATION_TABULAR_NUMS_STYLE,
  deriveAllFoundationLiveCardData,
  type FoundationGmsLiveBundle,
} from './foundationLiveProjections';

const RAW_SQL_SLUG_PATTERN = /\b[a-z]+_[a-z]+(?:_[a-z]+)*\b/;
const BASE_META = {
  source_system: 'mindlight',
  source_record_id: null,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-11-20T00:00:00Z',
  deleted_at: null,
} as const;

const LIVE_BUNDLE: FoundationGmsLiveBundle = {
  nowIso: '2026-12-07T12:00:00Z',
  averageNetInvestmentAssetsCents: 2_500_000_000,
  taxYear: 2026,
  householdsServed: 1_420,
  verifiedStandingCount: 2,
  form990CurrentCount: 2,
  pub78CertificateCount: 8,
  zeroPiiCleanRoomCount: 2,
  rfps: [
    {
      id: 'rfp-1',
      foundation_principal_id: 'fnd-1',
      tenant_id: 'fnd-1',
      title: 'Bay Area Food Security & Youth Literacy',
      program_area: 'Food Security',
      total_pool_cents: 200_000_000,
      min_award_cents: 5_000_000,
      max_award_cents: 50_000_000,
      due_at: '2027-02-18T00:00:00Z',
      status: 'open',
      eligibility_criteria: {},
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-15T00:00:00Z',
      deleted_at: null,
    },
  ],
  submissions: [
    {
      ...BASE_META,
      id: 'sub-1',
      rfp_id: 'rfp-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      tenant_id: 'fnd-1',
      submission_title: 'Oakland Pantry Cold Chain Expansion',
      program_area: 'Food Security',
      requested_amount_cents: 12_500_000,
      status: 'recommended',
      submitted_by: 'ed-1',
      submitted_at: '2026-11-01T00:00:00Z',
      decision_at: null,
      decision_notes: null,
      narrative_payload: {},
      budget_payload: {},
      data_room_snapshot_id: null,
    },
  ],
  reviews: [
    {
      ...BASE_META,
      id: 'rev-1',
      submission_id: 'sub-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      tenant_id: 'fnd-1',
      reviewer_user_id: 'officer-1',
      review_stage: 'program_review',
      recommendation: 'recommend_award',
      overall_score: 94,
      rubric_scores: {},
      conflict_of_interest_disclosed: false,
      internal_notes: 'Strong cold chain execution.',
      completed_at: '2026-11-18T00:00:00Z',
    },
  ],
  advisedFunds: [
    {
      ...BASE_META,
      id: 'fund-1',
      foundation_principal_id: 'fnd-1',
      advisor_principal_id: null,
      designated_nonprofit_id: null,
      tenant_id: 'fnd-1',
      fund_name: 'Pacific Horizon Core Endowment',
      fund_code: 'PHF-01',
      fund_type: 'unrestricted',
      balance_cents: 2_500_000_000,
      available_to_grant_cents: 135_000_000,
      spending_policy_rate: 0.05,
      status: 'active',
      primary_advisor_user_id: null,
      metadata: {},
    },
  ],
  awards: [
    {
      ...BASE_META,
      id: 'award-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      rfp_id: 'rfp-1',
      submission_id: 'sub-1',
      advised_fund_id: 'fund-1',
      tenant_id: 'fnd-1',
      award_number: 'PHF-2026-014',
      award_title: 'Oakland Pantry & Literacy Grant',
      award_amount_cents: 120_000_000,
      disbursed_cents: 90_000_000,
      restriction_type: 'program_restricted',
      grant_start_date: '2026-01-01',
      grant_end_date: '2026-12-31',
      status: 'active',
      agreement_signed_at: '2026-01-12T00:00:00Z',
      approved_by: 'officer-1',
      accepted_by: 'ed-1',
      reporting_requirements: [],
    },
    {
      ...BASE_META,
      id: 'award-2',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-2',
      rfp_id: 'rfp-1',
      submission_id: null,
      advised_fund_id: 'fund-1',
      tenant_id: 'fnd-1',
      award_number: 'PHF-2026-019',
      award_title: 'Harbor Civic Arts Stabilization',
      award_amount_cents: 45_000_000,
      disbursed_cents: 45_000_000,
      restriction_type: 'general_operating',
      grant_start_date: '2026-02-01',
      grant_end_date: '2026-12-31',
      status: 'active',
      agreement_signed_at: '2026-02-04T00:00:00Z',
      approved_by: 'officer-1',
      accepted_by: 'ed-2',
      reporting_requirements: [],
    },
  ],
  tranches: [
    {
      ...BASE_META,
      id: 'tranche-1',
      award_id: 'award-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      tenant_id: 'fnd-1',
      tranche_number: 1,
      amount_cents: 90_000_000,
      scheduled_date: '2026-02-01',
      disbursed_at: '2026-02-03T10:00:00Z',
      payment_method: 'ach',
      payment_reference: 'ACH-1001',
      status: 'disbursed',
      release_conditions: [],
      conditions_met_at: '2026-02-01T08:00:00Z',
      approved_by: 'officer-1',
    },
    {
      ...BASE_META,
      id: 'tranche-2',
      award_id: 'award-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      tenant_id: 'fnd-1',
      tranche_number: 2,
      amount_cents: 30_000_000,
      scheduled_date: '2026-12-15',
      disbursed_at: null,
      payment_method: 'wire',
      payment_reference: null,
      status: 'ready_for_release',
      release_conditions: ['Q4 pantry ledger verified'],
      conditions_met_at: '2026-12-01T08:00:00Z',
      approved_by: null,
    },
    {
      ...BASE_META,
      id: 'tranche-3',
      award_id: 'award-2',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-2',
      tenant_id: 'fnd-1',
      tranche_number: 1,
      amount_cents: 45_000_000,
      scheduled_date: '2026-03-01',
      disbursed_at: '2026-03-02T10:00:00Z',
      payment_method: 'ach',
      payment_reference: 'ACH-1044',
      status: 'reconciled',
      release_conditions: [],
      conditions_met_at: '2026-03-01T08:00:00Z',
      approved_by: 'officer-1',
    },
  ],
  siteVisits: [
    {
      ...BASE_META,
      id: 'visit-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      submission_id: 'sub-1',
      award_id: 'award-1',
      tenant_id: 'fnd-1',
      visit_title: 'Oakland Pantry Cold Chain Walkthrough',
      visit_mode: 'in_person',
      scheduled_start_at: '2026-11-18T18:00:00Z',
      scheduled_end_at: '2026-11-18T20:00:00Z',
      location_label: 'Oakland, CA',
      status: 'completed',
      agenda: 'Walkthrough refrigeration units',
      shared_summary: 'Verified cold chain logs and pantry intake.',
      lead_visitor_user_id: 'officer-1',
      host_contact_user_id: 'ed-1',
    },
    {
      ...BASE_META,
      id: 'visit-2',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-2',
      submission_id: null,
      award_id: 'award-2',
      tenant_id: 'fnd-1',
      visit_title: 'Harbor Civic Arts Q1 Walkthrough',
      visit_mode: 'in_person',
      scheduled_start_at: '2027-01-14T18:00:00Z',
      scheduled_end_at: null,
      location_label: 'Alameda, CA',
      status: 'confirmed',
      agenda: 'Review youth studio schedule',
      shared_summary: null,
      lead_visitor_user_id: 'officer-1',
      host_contact_user_id: 'ed-2',
    },
  ],
  clarificationThreads: [
    {
      ...BASE_META,
      id: 'thread-1',
      counterparty_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      submission_id: 'sub-1',
      award_id: 'award-1',
      site_visit_id: 'visit-1',
      tenant_id: 'np-1',
      subject: 'November Cold Chain Utility Voucher',
      topic_kind: 'budget',
      status: 'resolved',
      messages: [
        {
          id: 'm-1',
          sender_user_id: 'officer-1',
          sender_side: 'foundation',
          body: 'Please link the utility receipt.',
          citation_token: 'voucher:nov-2026',
          sent_at: '2026-11-22T10:00:00Z',
        },
      ],
      opened_by: 'officer-1',
      resolved_by: 'officer-1',
      resolved_at: '2026-11-23T12:00:00Z',
      last_message_at: '2026-11-23T12:00:00Z',
    },
  ],
  granteeProjections: [
    {
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      grant_id: 'grant-1',
      granted_scopes: ['assertions:read', 'financials:summary'],
      grant_expires_at: null,
      assertions: [
        {
          id: 'a-1',
          field_key: 'mission',
          entity_domain: 'org_record',
          value_scalar: 'Food access',
          value_structured: {},
          confidence: 0.99,
          verification_level: 'verified',
          observed_at: '2026-11-15T00:00:00Z',
          source_system: 'mindlight',
        },
      ],
      financial_summary: {
        nonprofit_id: 'np-1',
        nonprofit_name: 'Oak Street Community Services',
        ein: '94-1234567',
        fiscal_year: 2026,
        annual_revenue: 1_850_000,
        annual_expenses: 1_720_000,
        net_assets: 640_000,
        restricted_funds_cents: 12_500_000,
        unrestricted_funds_cents: 8_000_000,
        active_fund_count: 2,
      },
      projected_at: '2026-12-01T00:00:00Z',
    },
  ],
  granteeProfiles: {
    'np-1': {
      nonprofitId: 'np-1',
      legalName: 'Oak Street Community Services',
      ein: '94-1234567',
      foundationStatus: 'PC 509(a)(1)',
    },
    'np-2': {
      nonprofitId: 'np-2',
      legalName: 'Harbor Civic Arts',
      ein: '94-7654321',
      foundationStatus: 'PC 509(a)(2)',
    },
  },
  budgetLines: [
    { categoryLabel: 'Pantry Food', approvedCents: 60_000_000, actualOrProposedCents: 61_800_000 },
    {
      categoryLabel: 'Program Staff',
      approvedCents: 40_000_000,
      actualOrProposedCents: 40_800_000,
    },
  ],
};

describe('foundationLiveProjections', () => {
  it('computes live StakeholderCardResolvedData for all Foundation V8 cards without SQL slugs', () => {
    expect(FOUNDATION_TABULAR_NUMS_STYLE.fontVariantNumeric).toBe('tabular-nums');
    const resolved = deriveAllFoundationLiveCardData(LIVE_BUNDLE);

    const expectedFoundationCards = [
      'portfolio-overview',
      'fnd-payout-pace',
      'rfp-list',
      'fnd-applicant-fit-queue',
      'fnd-award-pool-allocation',
      'grantee-room',
      'fnd-milestone-heatmap',
      'verify-drawdowns',
      'approve-tranche',
      'fnd-clause-variance-guard',
      'fnd-wire-disbursement-log',
      'grantee-standing',
      'fnd-990-currency-check',
      'fnd-expenditure-responsibility',
      'site-visit-notes',
      'fnd-upcoming-visit-docket',
      'fnd-grantee-clarifications',
      'inspect-citations',
      'fnd-zero-pii-attestation',
      'fnd-outcome-cost-efficiency',
      'fnd-board-docket-pack',
      'fnd-990pf-payout-schedule',
    ];

    for (const key of expectedFoundationCards) {
      const cardData = resolved[key];
      expect(cardData, `Missing live projection for ${key}`).toBeDefined();
      expect(cardData.isEmpty, `Card ${key} should be populated with live data`).toBe(false);
      expect(cardData.provenanceBadge.length).toBeGreaterThan(0);
      expect(cardData.provenanceBadge).not.toMatch(RAW_SQL_SLUG_PATTERN);
      expect(cardData.headlineValue).not.toMatch(RAW_SQL_SLUG_PATTERN);
      expect(cardData.headlineUnit).not.toMatch(RAW_SQL_SLUG_PATTERN);
      expect(cardData.subline).not.toMatch(RAW_SQL_SLUG_PATTERN);
      expect(cardData.subline).not.toContain('\u2014');
    }

    expect(resolved['fnd-payout-pace']?.headlineValue).toBe('6.6%');
    expect(resolved['fnd-clause-variance-guard']?.headlineValue).toBe('3.0% max');
    expect(resolved['fnd-990pf-payout-schedule']?.headlineValue).toBe('Part XIV');
    expect(resolved['fnd-990pf-payout-schedule']?.headlineUnit).toBe('2 grants');
    expect(resolved['approve-tranche']?.headlineUnit).toBe('Tranche 2');
    expect(resolved['fnd-upcoming-visit-docket']?.headlineValue).toBe('Jan 14');
  });

  it('returns "Not recorded" and isEmpty=true when measurements are missing', () => {
    const emptyResolved = deriveAllFoundationLiveCardData(EMPTY_FOUNDATION_GMS_BUNDLE);
    const catalogKeys = [
      ...FOUNDATION_CATALOG_ENTRY.primaryRooms,
      ...FOUNDATION_CATALOG_ENTRY.moreRooms,
    ].flatMap((r) => r.cards.map((c) => c.key));

    for (const key of catalogKeys) {
      const cardData = emptyResolved[key];
      expect(cardData, `Missing empty projection for ${key}`).toBeDefined();
      expect(cardData.isEmpty).toBe(true);
      expect(cardData.headlineValue).toBe('Not recorded');
      expect(cardData.provenanceBadge).not.toMatch(RAW_SQL_SLUG_PATTERN);
    }
    expect(emptyResolved['portfolio-overview']?.cardState).toBe('not-connected');
    expect(emptyResolved['grantee-room']?.cardState).toBe('not-connected');
    expect(emptyResolved['verify-drawdowns']?.cardState).toBe('empty');
  });

  it('emits stencilPayload matching resolveCardStencil across all populated foundation cards', () => {
    const resolved = deriveAllFoundationLiveCardData(LIVE_BUNDLE);
    const allCards = [
      ...FOUNDATION_CATALOG_ENTRY.primaryRooms,
      ...FOUNDATION_CATALOG_ENTRY.moreRooms,
    ].flatMap((r) => r.cards);
    const shared = new Set(['connections', 'people', 'custom-workspaces', 'needs-you']);

    for (const card of allCards) {
      if (shared.has(card.key)) continue;
      const spec = resolveCardStencil(card);
      const data = resolved[card.key];
      expect(data.stencilPayload?.kind, `${card.key} stencil kind`).toBe(spec.kind);
      if (spec.kind === 'chart' && data.stencilPayload?.kind === 'chart') {
        expect(data.stencilPayload.plot.variant).toBe(spec.variant);
      }
    }
  });
});
