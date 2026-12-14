import { describe, expect, it } from 'vitest';
import {
  buildForm990PfPartXivSchedule,
  calculateQualifyingPayoutPace,
  evaluateBudgetLineVarianceGuard,
  formatRestrictionPurposeLabel,
} from './foundationGmsCalculators';
import type { FoundationGrantAward, FoundationGrantTranche } from './foundationGmsTypes';

const AWARD: FoundationGrantAward = {
  id: 'a-1',
  foundation_principal_id: 'fnd-1',
  nonprofit_id: 'np-1',
  rfp_id: null,
  submission_id: null,
  advised_fund_id: null,
  tenant_id: 'fnd-1',
  award_number: 'PHF-2026-01',
  award_title: 'Community Pantry Support',
  award_amount_cents: 10_000_000,
  disbursed_cents: 5_000_000,
  restriction_type: 'general_operating',
  grant_start_date: '2026-01-01',
  grant_end_date: '2026-12-31',
  status: 'active',
  agreement_signed_at: '2026-01-05T00:00:00Z',
  approved_by: 'u-1',
  accepted_by: 'u-2',
  reporting_requirements: [],
  source_system: 'mindlight',
  source_record_id: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-05T00:00:00Z',
  deleted_at: null,
};

const TRANCHE: FoundationGrantTranche = {
  id: 't-1',
  award_id: 'a-1',
  foundation_principal_id: 'fnd-1',
  nonprofit_id: 'np-1',
  tenant_id: 'fnd-1',
  tranche_number: 1,
  amount_cents: 5_000_000,
  scheduled_date: '2026-02-01',
  disbursed_at: '2026-02-02T00:00:00Z',
  payment_method: 'ach',
  payment_reference: 'ACH-01',
  status: 'disbursed',
  release_conditions: [],
  conditions_met_at: '2026-02-01T00:00:00Z',
  approved_by: 'u-1',
  source_system: 'mindlight',
  source_record_id: null,
  created_at: '2026-01-10T00:00:00Z',
  updated_at: '2026-02-02T00:00:00Z',
  deleted_at: null,
};

describe('foundationGmsCalculators', () => {
  it('computes 5% payout pace, >10% budget variance guard, and Form 990-PF Part XIV rows', () => {
    expect(formatRestrictionPurposeLabel('general_operating')).toBe('General operating support');

    const pace = calculateQualifyingPayoutPace({
      averageNetInvestmentAssetsCents: 100_000_000,
      awards: [AWARD],
      tranches: [TRANCHE],
    });
    expect(pace.measured).toBe(true);
    expect(pace.effectivePayoutRatePct).toBe(5);
    expect(pace.status).toBe('ahead');

    const variance = evaluateBudgetLineVarianceGuard([
      { categoryLabel: 'Food', approvedCents: 1_000_000, actualOrProposedCents: 1_150_000 },
    ]);
    expect(variance.requiresFormalAmendment).toBe(true);
    expect(variance.maxVariancePct).toBe(15);

    const schedule = buildForm990PfPartXivSchedule({
      awards: [AWARD],
      tranches: [TRANCHE],
      taxYear: 2026,
    });
    expect(schedule.rowCount).toBe(1);
    expect(schedule.totalPaidCents).toBe(5_000_000);
    expect(schedule.rows[0]?.recipientEin).toBe('Not recorded');
  });
});
