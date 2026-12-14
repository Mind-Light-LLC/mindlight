import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import { appendFallbackChartAndOverlayRows } from './stakeholderRecordFallbackRows';
import type { StakeholderRecordRow } from './stakeholderRecordRows';

describe('appendFallbackChartAndOverlayRows', () => {
  const card = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms[1].cards[0];
  const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
  const ctx = {
    updatedAt: 'Dec 8, 2026',
    sourceLabel: 'Verified ledger',
    orgName: 'Acme Corp',
    baseFields: [{ label: 'Source', value: 'Ledger' }],
  };

  it('appends allocation, donut, bar, shift hold, and benefit pass fallback rows', () => {
    const rows: StakeholderRecordRow[] = [];
    appendFallbackChartAndOverlayRows(
      rows,
      card,
      {
        ...base,
        stencilPayload: undefined,
        chart: {
          kind: 'allocation',
          items: [{ label: 'Pool', current: 25, max: 100, formatted: '$25K' }],
        },
        stagedShiftHold: {
          id: 'h-1',
          corporate_principal_id: 'c-1',
          nonprofit_id: 'np-1',
          tenant_id: 'np-1',
          opportunity_id: null,
          shift_title: 'Pantry Shift',
          shift_starts_at: '2026-12-12T17:00:00.000Z',
          spots_held: 10,
          staged_grant_cents: 150000,
          source_channel: 'slack',
          ab488_verified: true,
          status: 'staged',
          governed_action_id: null,
          requested_by: 'u-1',
          approved_by: null,
          hold_expires_at: null,
          receipt_digest: null,
          created_at: '2026-12-08T00:00:00.000Z',
          updated_at: '2026-12-08T00:00:00.000Z',
          deleted_at: null,
        },
        activePassAllowance: {
          id: 'pass-1',
          nonprofit_id: 'np-1',
          beneficiary_principal_id: 'b-1',
          tenant_id: 'np-1',
          program_label: 'Transit',
          allowance_cents: 20000,
          remaining_cents: 12500,
          allowed_mcc_categories: ['grocery', 'transit'],
          pass_status: 'active',
          zero_pii_attestation: true,
          expires_at: null,
          created_at: '2026-12-08T00:00:00.000Z',
          updated_at: '2026-12-08T00:00:00.000Z',
          deleted_at: null,
        },
      },
      ctx,
    );
    expect(rows.map((r) => r.status)).toEqual(['Staged', 'Staged', 'Active']);

    const chartRows: StakeholderRecordRow[] = [];
    appendFallbackChartAndOverlayRows(
      chartRows,
      card,
      {
        ...base,
        stencilPayload: undefined,
        chart: {
          kind: 'donut',
          slices: [{ label: 'Deployed', value: 50, displayValue: '$50K', tone: 'accent' }],
        },
      },
      ctx,
    );
    appendFallbackChartAndOverlayRows(
      chartRows,
      card,
      {
        ...base,
        stencilPayload: undefined,
        chart: { kind: 'bars', groups: [{ label: 'Q4', primary: 12000 }] },
      },
      ctx,
    );
    expect(chartRows.map((r) => r.title)).toEqual(['Deployed', 'Q4']);
  });
});
