import { describe, expect, it } from 'vitest';
import { resolveCardStencil, type CorporateCsrPolicy, type TeamVolunteerShiftHold } from '@api';
import { CORPORATE_CATALOG_ENTRY } from '../../../api/domains/stakeholderWorkspaces/stakeholderCardKindsCorporate';
import type {
  CorporateEmployeeRosterRow,
  CorporateMatchRequestRow,
  CorporatePayoutBatchRow,
  CorporateVolunteerLogRow,
} from '../../../api/domains/clearinghouse/corporateCsrLiveTypes';
import {
  CORPORATE_LIVE_CARD_KEYS,
  CORPORATE_NUMERIC_STYLE,
  CORPORATE_TABULAR_NUMS_CLASS,
  buildCorporateCsrLiveProjections,
  type CorporateCsrLiveDataset,
} from './corporateCsrLiveProjections';

const SHARED_GENERIC_KEYS = new Set(['needs-you', 'connections', 'people', 'custom-workspaces']);
const VALID_PROVENANCE_BADGES = new Set([
  'Verified ledger',
  'Partner stream',
  'Coordinator signed',
  'Workspace record',
]);
const SQL_SLUG_PATTERN = /\b[a-z]+_[a-z]+\b/;

const emptyDataset: CorporateCsrLiveDataset = {
  corporateName: 'Acme Corp',
  fiscalYear: 2026,
  policy: null,
  employees: [],
  matchRequests: [],
  payoutBatches: [],
  volunteerLogs: [],
  shiftHolds: [],
  nowIso: '2026-12-07T18:00:00.000Z',
};

const samplePolicy: CorporateCsrPolicy = {
  id: 'pol-1',
  principal_id: 'corp-1',
  tenant_id: 'corp-1',
  annual_pool_cents: 15000000,
  deployed_cents: 8450000,
  match_ratio: 1,
  per_employee_cap_cents: 500000,
  team_grant_auto_limit_cents: 250000,
  cover_processing_fees: true,
  require_ca_ab488_verified: true,
  slack_team_id: 'T09MINDLIGHT',
  mcp_enabled: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-12-07T00:00:00Z',
  deleted_at: null,
};

const sampleEmployees: CorporateEmployeeRosterRow[] = [
  {
    id: 'emp-1',
    corporate_principal_id: 'corp-1',
    tenant_id: 'corp-1',
    employee_email: 'maya@acme.org',
    display_name: 'Maya Lin',
    department: 'Engineering',
    annual_match_cap_cents: 500000,
    matched_ytd_cents: 440000,
    vto_allowance_hours: 16,
    vto_used_hours: 12,
    is_active: true,
    slack_user_id: 'U1',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    deleted_at: null,
  },
  {
    id: 'emp-2',
    corporate_principal_id: 'corp-1',
    tenant_id: 'corp-1',
    employee_email: 'sam@acme.org',
    display_name: 'Sam Patel',
    department: 'Operations',
    annual_match_cap_cents: 500000,
    matched_ytd_cents: 120000,
    vto_allowance_hours: 16,
    vto_used_hours: 4,
    is_active: true,
    slack_user_id: 'U2',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    deleted_at: null,
  },
];

const sampleMatches: CorporateMatchRequestRow[] = [
  {
    id: 'm-1',
    corporate_principal_id: 'corp-1',
    employee_id: 'emp-1',
    nonprofit_id: 'np-1',
    recipient_name: 'Oakland Pantry',
    recipient_ein: '94-1234567',
    ntee_code: 'K31',
    source: 'every_org_auto',
    every_org_charge_id: 'chg-1',
    receipt_storage_path: null,
    employee_gift_cents: 200000,
    requested_match_cents: 200000,
    fee_coverage_cents: 4000,
    fiscal_year: 2026,
    status: 'paid',
    ab488_verified: true,
    ofac_cleared: true,
    irs_pub1771_compliant: true,
    quid_pro_quo_zero: true,
    payout_batch_id: 'batch-11',
    submitted_at: '2026-11-10T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    deleted_at: null,
  },
  {
    id: 'm-2',
    corporate_principal_id: 'corp-1',
    employee_id: 'emp-2',
    nonprofit_id: 'np-2',
    recipient_name: 'Mission Reading',
    recipient_ein: '94-7654321',
    ntee_code: 'B20',
    source: 'slack_tap',
    every_org_charge_id: null,
    receipt_storage_path: 'receipts/m2.pdf',
    employee_gift_cents: 120000,
    requested_match_cents: 120000,
    fee_coverage_cents: 2400,
    fiscal_year: 2026,
    status: 'staged',
    ab488_verified: true,
    ofac_cleared: true,
    irs_pub1771_compliant: true,
    quid_pro_quo_zero: true,
    payout_batch_id: null,
    submitted_at: '2026-12-02T10:00:00Z',
    updated_at: '2026-12-02T10:00:00Z',
    deleted_at: null,
  },
];

const sampleBatches: CorporatePayoutBatchRow[] = [
  {
    id: 'batch-11',
    corporate_principal_id: 'corp-1',
    batch_label: 'Batch #11 paid',
    fiscal_year: 2026,
    fiscal_quarter: 'Q4',
    total_match_cents: 200000,
    total_fee_coverage_cents: 4000,
    charity_count: 1,
    request_count: 1,
    status: 'settled',
    controller_approved_by: 'controller-1',
    controller_approved_at: '2026-11-30T10:00:00Z',
    ach_settled_at: '2026-12-01T10:00:00Z',
    created_at: '2026-11-28T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    deleted_at: null,
  },
];

const sampleVolunteerLogs: CorporateVolunteerLogRow[] = [
  {
    id: 'vl-1',
    corporate_principal_id: 'corp-1',
    employee_id: 'emp-1',
    nonprofit_id: 'np-1',
    nonprofit_name: 'Oakland Pantry',
    nonprofit_ein: '94-1234567',
    shift_hold_id: 'hold-1',
    hours_logged: 12,
    vto_hours_claimed: 12,
    dollars_for_doers_rate_cents: 2500,
    staged_grant_cents: 30000,
    waiver_signed: true,
    wallet_pass_synced: true,
    status: 'grant_staged',
    logged_at: '2026-11-15T10:00:00Z',
    updated_at: '2026-11-15T10:00:00Z',
    deleted_at: null,
  },
];

const sampleShiftHolds: TeamVolunteerShiftHold[] = [
  {
    id: 'hold-1',
    corporate_principal_id: 'corp-1',
    nonprofit_id: 'np-1',
    tenant_id: 'np-1',
    opportunity_id: null,
    shift_title: 'Oakland Pantry Saturday Shift',
    shift_starts_at: '2026-12-13T17:00:00Z',
    spots_held: 15,
    staged_grant_cents: 250000,
    source_channel: 'slack',
    ab488_verified: true,
    status: 'approved',
    governed_action_id: null,
    requested_by: 'emp-1',
    approved_by: 'coord-1',
    hold_expires_at: null,
    receipt_digest: 'abc123',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
    deleted_at: null,
  },
];

const liveDataset: CorporateCsrLiveDataset = {
  corporateName: 'Acme Corp',
  fiscalYear: 2026,
  policy: samplePolicy,
  employees: sampleEmployees,
  matchRequests: sampleMatches,
  payoutBatches: sampleBatches,
  volunteerLogs: sampleVolunteerLogs,
  shiftHolds: sampleShiftHolds,
  partnerOutcomeCount: 3840,
  quarterlyOutcomeSeries: [780, 910, 1020, 1130],
  pendingNominationNames: ['East Bay Food Rescue', 'Mission Tutoring'],
  nowIso: '2026-12-07T18:00:00.000Z',
};

describe('corporateCsrLiveProjections', () => {
  it('covers every non-generic Corporate CSR V8 card in CORPORATE_CATALOG_ENTRY', () => {
    const catalogCorporateKeys = [
      ...CORPORATE_CATALOG_ENTRY.primaryRooms,
      ...CORPORATE_CATALOG_ENTRY.moreRooms,
    ]
      .flatMap((room) => room.cards.map((c) => c.key))
      .filter((key) => !SHARED_GENERIC_KEYS.has(key));

    const covered = new Set<string>(CORPORATE_LIVE_CARD_KEYS);
    for (const key of catalogCorporateKeys) {
      expect(covered.has(key)).toBe(true);
    }
    expect(CORPORATE_TABULAR_NUMS_CLASS).toBe('tabular-nums');
    expect(CORPORATE_NUMERIC_STYLE.fontVariantNumeric).toBe('tabular-nums');
  });

  it('returns "Not recorded" and human-readable provenance for all cards when unmeasured', () => {
    const projections = buildCorporateCsrLiveProjections(emptyDataset);
    for (const key of CORPORATE_LIVE_CARD_KEYS) {
      const card = projections[key];
      expect(card.isEmpty).toBe(true);
      expect(card.headlineValue).toBe('Not recorded');
      expect(card.subline).toBe('Not recorded');
      expect(card.chart).toBeNull();
      expect(VALID_PROVENANCE_BADGES.has(card.provenanceBadge)).toBe(true);
      expect(SQL_SLUG_PATTERN.test(card.citation.tableName)).toBe(false);
    }
  });

  it('computes live metrics with zero SQL slugs and zero em dashes across all 26 cards', () => {
    const projections = buildCorporateCsrLiveProjections(liveDataset);
    for (const key of CORPORATE_LIVE_CARD_KEYS) {
      const card = projections[key];
      expect(card.isEmpty).toBe(false);
      expect(card.headlineValue.length).toBeGreaterThan(0);
      expect(VALID_PROVENANCE_BADGES.has(card.provenanceBadge)).toBe(true);

      const userFacingStrings = [
        card.headlineValue,
        card.headlineUnit,
        card.subline,
        card.provenanceBadge,
        card.citation.tableName,
        card.citation.citationToken,
        ...card.citation.fields.flatMap((f) => [f.label, f.value]),
      ];
      for (const text of userFacingStrings) {
        expect(text).not.toContain('\u2014');
        expect(SQL_SLUG_PATTERN.test(text)).toBe(false);
      }
    }

    expect(projections['corp-budget-pulse'].headlineValue).toBe('56.3%');
    expect(projections['corp-participation-rate'].headlineValue).toBe('100.0%');
    expect(projections['corp-employee-caps'].headlineValue).toBe('$5,000');
    expect(projections['corp-irs-1771-audit'].headlineValue).toBe('100.0%');
    expect(projections['corp-controller-close-pack'].headlineValue).toBe('Q4 Ready');
    expect(projections['corp-vto-allowance'].headlineValue).toBe('12 hrs');

    const allCards = [
      ...CORPORATE_CATALOG_ENTRY.primaryRooms,
      ...CORPORATE_CATALOG_ENTRY.moreRooms,
    ].flatMap((r) => r.cards);
    for (const key of CORPORATE_LIVE_CARD_KEYS) {
      const card = allCards.find((c) => c.key === key)!;
      const spec = resolveCardStencil(card);
      const data = projections[key];
      expect(data.stencilPayload?.kind, `${key} stencil kind`).toBe(spec.kind);
      if (spec.kind === 'chart' && data.stencilPayload?.kind === 'chart') {
        expect(data.stencilPayload.plot.variant).toBe(spec.variant);
      }
    }

    const empty = buildCorporateCsrLiveProjections(emptyDataset);
    expect(empty['csr-pool'].cardState).toBe('not-connected');
    expect(empty['corp-slack-bot-feed'].cardState).toBe('not-connected');
    expect(empty['corp-mcp-agent-policy'].cardState).toBe('not-connected');
  });
});
