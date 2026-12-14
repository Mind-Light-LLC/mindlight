import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, resolveCardStencil } from '@api';
import {
  buildCorporateCsrLiveProjections,
  type CorporateCsrLiveDataset,
} from './corporateCsrLiveProjections';

const SAMPLE_DS: CorporateCsrLiveDataset = {
  corporateName: 'Acme Corp',
  fiscalYear: 2026,
  nowIso: '2026-12-07T18:00:00Z',
  partnerOutcomeCount: 1250,
  quarterlyOutcomeSeries: [300, 400, 550],
  pendingNominationNames: ['East Bay Food Rescue'],
  policy: {
    id: 'pol-1',
    principal_id: 'corp-1',
    tenant_id: 'corp-1',
    annual_pool_cents: 15_000_000,
    deployed_cents: 8_450_000,
    match_ratio: 1,
    per_employee_cap_cents: 500_000,
    team_grant_auto_limit_cents: 250_000,
    cover_processing_fees: true,
    require_ca_ab488_verified: true,
    slack_team_id: 'T09',
    mcp_enabled: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-11-28T00:00:00Z',
    deleted_at: null,
  },
  employees: [
    {
      id: 'emp-1',
      corporate_principal_id: 'corp-1',
      tenant_id: 'corp-1',
      employee_email: 'maya@acme.org',
      display_name: 'Maya Lin',
      department: 'Engineering',
      annual_match_cap_cents: 500_000,
      matched_ytd_cents: 200_000,
      vto_allowance_hours: 16,
      vto_used_hours: 8,
      is_active: true,
      slack_user_id: 'U1',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-11-29T00:00:00Z',
      deleted_at: null,
    },
  ],
  matchRequests: [
    {
      id: 'm-1',
      corporate_principal_id: 'corp-1',
      employee_id: 'emp-1',
      nonprofit_id: 'np-1',
      recipient_name: 'Oakland Pantry',
      recipient_ein: '94-1234567',
      ntee_code: 'K31',
      source: 'slack_tap',
      every_org_charge_id: null,
      receipt_storage_path: null,
      employee_gift_cents: 100_000,
      requested_match_cents: 100_000,
      fee_coverage_cents: 2_000,
      fiscal_year: 2026,
      status: 'paid',
      ab488_verified: true,
      ofac_cleared: true,
      irs_pub1771_compliant: true,
      quid_pro_quo_zero: true,
      payout_batch_id: 'b-1',
      submitted_at: '2026-11-20T00:00:00Z',
      updated_at: '2026-11-30T00:00:00Z',
      deleted_at: null,
    },
  ],
  payoutBatches: [
    {
      id: 'b-1',
      corporate_principal_id: 'corp-1',
      batch_label: 'Batch #11',
      fiscal_year: 2026,
      fiscal_quarter: 'Q4',
      total_match_cents: 100_000,
      total_fee_coverage_cents: 2_000,
      charity_count: 1,
      request_count: 1,
      status: 'settled',
      controller_approved_by: 'ctrl-1',
      controller_approved_at: '2026-11-29T00:00:00Z',
      ach_settled_at: '2026-11-30T00:00:00Z',
      created_at: '2026-11-28T00:00:00Z',
      updated_at: '2026-11-30T00:00:00Z',
      deleted_at: null,
    },
  ],
  volunteerLogs: [
    {
      id: 'v-1',
      corporate_principal_id: 'corp-1',
      employee_id: 'emp-1',
      nonprofit_id: 'np-1',
      nonprofit_name: 'Oakland Pantry',
      nonprofit_ein: '94-1234567',
      shift_hold_id: 'h-1',
      hours_logged: 8,
      vto_hours_claimed: 8,
      dollars_for_doers_rate_cents: 2500,
      staged_grant_cents: 20000,
      waiver_signed: true,
      wallet_pass_synced: true,
      status: 'grant_staged',
      logged_at: '2026-11-25T00:00:00Z',
      updated_at: '2026-11-25T00:00:00Z',
      deleted_at: null,
    },
  ],
  shiftHolds: [
    {
      id: 'h-1',
      corporate_principal_id: 'corp-1',
      nonprofit_id: 'np-1',
      tenant_id: 'np-1',
      opportunity_id: null,
      shift_title: 'Saturday Pantry',
      shift_starts_at: '2026-12-13T17:00:00Z',
      spots_held: 10,
      staged_grant_cents: 250_000,
      source_channel: 'slack',
      ab488_verified: true,
      status: 'approved',
      governed_action_id: null,
      requested_by: 'emp-1',
      approved_by: null,
      hold_expires_at: null,
      receipt_digest: null,
      created_at: '2026-11-25T00:00:00Z',
      updated_at: '2026-11-30T00:00:00Z',
      deleted_at: null,
    },
  ],
};

describe('stakeholderLiveCorporateMoreStencils', () => {
  it('enriches Impact Proof, Vetting, Receipts, and Channels corporate cards with matching stencils and real record syncedAtIso', () => {
    const projections = buildCorporateCsrLiveProjections(SAMPLE_DS);
    const secondaryKeys = [
      'impact-proof-export',
      'corp-sdg-cause-mix',
      'corp-verified-outcomes',
      'corp-board-deck-brief',
      'verify-charity-standing',
      'corp-sanctions-ofac-guard',
      'corp-pending-nominations',
      'corp-holdback-exceptions',
      'consolidated-receipts',
      'corp-irs-1771-audit',
      'corp-fee-coverage-ledger',
      'corp-controller-close-pack',
      'corp-slack-bot-feed',
      'corp-mcp-agent-policy',
    ] as const;
    const allCards = [
      ...STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms,
      ...STAKEHOLDER_CARD_CATALOG.corporate.moreRooms,
    ].flatMap((r) => r.cards);

    for (const key of secondaryKeys) {
      const card = allCards.find((c) => c.key === key)!;
      const spec = resolveCardStencil(card);
      const data = projections[key];
      expect(data.stencilPayload?.kind, `${key} stencil kind`).toBe(spec.kind);
      if (spec.kind === 'chart' && data.stencilPayload?.kind === 'chart') {
        expect(data.stencilPayload.plot.variant).toBe(spec.variant);
      }
      expect(data.citation.syncedAtIso).not.toBe('2026-12-07T18:00:00Z');
      expect(data.citation.syncedAtIso).toBe(
        key === 'corp-mcp-agent-policy' ? '2026-11-28T00:00:00Z' : '2026-11-30T00:00:00Z',
      );
    }
  });
});
