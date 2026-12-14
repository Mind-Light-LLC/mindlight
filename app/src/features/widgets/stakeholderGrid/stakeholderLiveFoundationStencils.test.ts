import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import { resolveCardStaleNotice } from './StakeholderCardStateFrame';
import {
  EMPTY_FOUNDATION_GMS_BUNDLE,
  deriveAllFoundationLiveCardData,
  type FoundationGmsLiveBundle,
} from './foundationLiveProjections';

const SAMPLE_FOUNDATION_BUNDLE: FoundationGmsLiveBundle = {
  nowIso: '2026-12-07T12:00:00Z',
  averageNetInvestmentAssetsCents: 2_500_000_000,
  taxYear: 2026,
  householdsServed: 1_420,
  verifiedStandingCount: 1,
  form990CurrentCount: 1,
  pub78CertificateCount: 4,
  zeroPiiCleanRoomCount: 1,
  rfps: [
    {
      id: 'rfp-1',
      foundation_principal_id: 'fnd-1',
      tenant_id: 'fnd-1',
      title: 'Food Resilience Fund',
      program_area: 'Food Security',
      total_pool_cents: 100_000_000,
      min_award_cents: 5_000_000,
      max_award_cents: 25_000_000,
      due_at: '2027-02-01T00:00:00Z',
      status: 'open',
      eligibility_criteria: {},
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-15T00:00:00Z',
      deleted_at: null,
    },
  ],
  submissions: [
    {
      id: 'sub-1',
      rfp_id: 'rfp-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      tenant_id: 'fnd-1',
      submission_title: 'Pantry Cold Chain',
      program_area: 'Food Security',
      requested_amount_cents: 10_000_000,
      status: 'recommended',
      submitted_by: 'ed-1',
      submitted_at: '2026-11-01T00:00:00Z',
      decision_at: null,
      decision_notes: null,
      narrative_payload: {},
      budget_payload: {},
      data_room_snapshot_id: null,
      source_system: 'mindlight',
      source_record_id: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-18T00:00:00Z',
      deleted_at: null,
    },
  ],
  reviews: [],
  advisedFunds: [],
  awards: [
    {
      id: 'aw-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      rfp_id: 'rfp-1',
      submission_id: 'sub-1',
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
      agreement_signed_at: '2026-01-10T00:00:00Z',
      approved_by: 'off-1',
      accepted_by: 'ed-1',
      reporting_requirements: [],
      source_system: 'mindlight',
      source_record_id: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-20T00:00:00Z',
      deleted_at: null,
    },
  ],
  tranches: [
    {
      id: 'tr-1',
      award_id: 'aw-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      tenant_id: 'fnd-1',
      tranche_number: 1,
      amount_cents: 60_000_000,
      scheduled_date: '2026-12-10',
      disbursed_at: '2026-11-10T00:00:00Z',
      payment_method: 'ach',
      payment_reference: 'ACH-1',
      status: 'disbursed',
      release_conditions: [],
      conditions_met_at: '2026-11-01T00:00:00Z',
      approved_by: 'off-1',
      source_system: 'mindlight',
      source_record_id: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-20T00:00:00Z',
      deleted_at: null,
    },
    {
      id: 'tr-2',
      award_id: 'aw-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      tenant_id: 'fnd-1',
      tranche_number: 2,
      amount_cents: 60_000_000,
      scheduled_date: '2026-12-12',
      disbursed_at: null,
      payment_method: 'wire',
      payment_reference: null,
      status: 'ready_for_release',
      release_conditions: ['Q4 verified'],
      conditions_met_at: '2026-11-22T00:00:00Z',
      approved_by: null,
      source_system: 'mindlight',
      source_record_id: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-22T00:00:00Z',
      deleted_at: null,
    },
  ],
  siteVisits: [
    {
      id: 'sv-1',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      submission_id: null,
      award_id: 'aw-1',
      tenant_id: 'fnd-1',
      visit_title: 'Oakland Visit',
      visit_mode: 'in_person',
      scheduled_start_at: '2026-11-18T18:00:00Z',
      scheduled_end_at: null,
      location_label: 'Oakland',
      status: 'completed',
      agenda: 'Review',
      shared_summary: 'Verified',
      lead_visitor_user_id: 'off-1',
      host_contact_user_id: 'ed-1',
      source_system: 'mindlight',
      source_record_id: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-18T00:00:00Z',
      deleted_at: null,
    },
    {
      id: 'sv-2',
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      submission_id: null,
      award_id: 'aw-1',
      tenant_id: 'fnd-1',
      visit_title: 'Q1 Walkthrough',
      visit_mode: 'in_person',
      scheduled_start_at: '2026-12-11T18:00:00Z',
      scheduled_end_at: null,
      location_label: 'Alameda',
      status: 'confirmed',
      agenda: 'Review',
      shared_summary: null,
      lead_visitor_user_id: 'off-1',
      host_contact_user_id: 'ed-1',
      source_system: 'mindlight',
      source_record_id: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-21T00:00:00Z',
      deleted_at: null,
    },
  ],
  clarificationThreads: [
    {
      id: 'th-1',
      counterparty_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      submission_id: null,
      award_id: 'aw-1',
      site_visit_id: null,
      tenant_id: 'np-1',
      subject: 'Utility voucher citation',
      topic_kind: 'budget',
      status: 'open',
      messages: [
        {
          id: 'm1',
          sender_user_id: 'off-1',
          sender_side: 'foundation',
          body: 'Link voucher',
          citation_token: 'v-1',
          sent_at: '2026-11-22T10:00:00Z',
        },
      ],
      opened_by: 'off-1',
      resolved_by: null,
      resolved_at: null,
      last_message_at: '2026-11-22T10:00:00Z',
      source_system: 'mindlight',
      source_record_id: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-11-22T10:00:00Z',
      deleted_at: null,
    },
  ],
  granteeProjections: [
    {
      foundation_principal_id: 'fnd-1',
      nonprofit_id: 'np-1',
      grant_id: 'gr-1',
      granted_scopes: ['financials:summary'],
      grant_expires_at: null,
      assertions: [
        {
          id: 'a-1',
          field_key: 'households_served',
          entity_domain: 'programs',
          value_scalar: '1420',
          value_structured: null,
          confidence: 1,
          verification_level: 'ledger_verified',
          observed_at: '2026-11-15T00:00:00Z',
          source_system: 'mindlight',
        },
      ],
      financial_summary: {
        nonprofit_id: 'np-1',
        nonprofit_name: 'Oak Street Community Services',
        ein: '94-1234567',
        fiscal_year: 2026,
        annual_revenue: 1_000_000,
        annual_expenses: 900_000,
        net_assets: 500_000,
        restricted_funds_cents: 10_000_000,
        unrestricted_funds_cents: 20_000_000,
        active_fund_count: 2,
      },
      projected_at: '2026-12-01T00:00:00Z',
    },
  ],
  budgetLines: [
    { categoryLabel: 'Food', approvedCents: 10_000_000, actualOrProposedCents: 10_400_000 },
  ],
};

describe('stakeholderLiveFoundationStencils', () => {
  it('enriches all 23 live foundation cards with catalog-matching stencils and real record syncedAtIso', () => {
    const resolved = deriveAllFoundationLiveCardData(SAMPLE_FOUNDATION_BUNDLE);
    const cards = [
      ...STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.foundation.moreRooms,
    ].flatMap((r) => r.cards);

    for (const card of cards) {
      if (card.key === 'connections' || card.key === 'people' || card.key === 'custom-workspaces') {
        continue;
      }
      const data = resolved[card.key];
      const spec = resolveCardStencil(card);
      expect(data.isEmpty, `${card.key} should be populated`).toBe(false);
      expect(data.stencilPayload?.kind, `${card.key} stencil kind`).toBe(spec.kind);
      if (spec.kind === 'chart' && data.stencilPayload?.kind === 'chart') {
        expect(data.stencilPayload.plot.variant).toBe(spec.variant);
      }
      expect(data.citation.syncedAtIso).not.toBe('2026-12-07T12:00:00Z');
    }
  });

  it('preserves historical record syncedAtIso and detects staleness on partial foundation bundles without nowIso', () => {
    const rfpOnlyBundle: FoundationGmsLiveBundle = {
      ...EMPTY_FOUNDATION_GMS_BUNDLE,
      rfps: [
        {
          ...SAMPLE_FOUNDATION_BUNDLE.rfps[0],
          updated_at: '2026-01-15T10:00:00.000Z',
        },
      ],
    };
    const rfpResolved = deriveAllFoundationLiveCardData(rfpOnlyBundle);
    const poolAlloc = rfpResolved['fnd-award-pool-allocation'];
    expect(poolAlloc.isEmpty).toBe(false);
    expect(poolAlloc.citation.syncedAtIso).toBe('2026-01-15T10:00:00.000Z');
    expect(resolveCardStaleNotice(poolAlloc, '2026-06-01T00:00:00.000Z')).toBeDefined();

    const awardsOnlyBundle: FoundationGmsLiveBundle = {
      ...EMPTY_FOUNDATION_GMS_BUNDLE,
      averageNetInvestmentAssetsCents: 2_500_000_000,
      verifiedStandingCount: 1,
      form990CurrentCount: 1,
      pub78CertificateCount: 1,
      awards: [
        {
          ...SAMPLE_FOUNDATION_BUNDLE.awards[0],
          updated_at: '2026-01-15T10:00:00.000Z',
        },
      ],
    };
    const awardsResolved = deriveAllFoundationLiveCardData(awardsOnlyBundle);
    for (const key of [
      'fnd-payout-pace',
      'grantee-standing',
      'fnd-990-currency-check',
      'fnd-expenditure-responsibility',
    ] as const) {
      expect(awardsResolved[key].isEmpty).toBe(false);
      expect(awardsResolved[key].citation.syncedAtIso).toBe('2026-01-15T10:00:00.000Z');
      expect(resolveCardStaleNotice(awardsResolved[key], '2026-06-01T00:00:00.000Z')).toBeDefined();
    }
  });
});
