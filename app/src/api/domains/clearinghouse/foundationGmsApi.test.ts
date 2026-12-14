import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FoundationGrantAward, FoundationGrantTranche } from './foundationGmsTypes';

interface MockResponse {
  data: unknown;
  error: { message: string } | null;
}

const tableResponses = new Map<string, MockResponse[]>();
let mockAuthUserId: string | null = 'officer-1';

function queueResponse(table: string, data: unknown, error: { message: string } | null = null) {
  const existing = tableResponses.get(table) ?? [];
  existing.push({ data, error });
  tableResponses.set(table, existing);
}

function nextResponse(table: string): MockResponse {
  return tableResponses.get(table)?.shift() ?? { data: null, error: null };
}

function makeChain(table: string) {
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    insert: () => chain,
    upsert: () => chain,
    update: () => chain,
    eq: () => chain,
    in: () => chain,
    is: () => chain,
    order: () => chain,
    limit: () => Promise.resolve(nextResponse(table)),
    single: () => Promise.resolve(nextResponse(table)),
    maybeSingle: () => Promise.resolve(nextResponse(table)),
    then: (onFulfilled: (v: MockResponse) => unknown) =>
      Promise.resolve(nextResponse(table)).then(onFulfilled),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      from: (table: string) => makeChain(table),
      auth: {
        getUser: () =>
          Promise.resolve({
            data: { user: mockAuthUserId ? { id: mockAuthUserId } : null },
            error: null,
          }),
      },
    },
  },
}));

const {
  appendBilateralClarificationMessage,
  buildForm990PfPartXivSchedule,
  calculateQualifyingPayoutPace,
  createBilateralClarificationThread,
  createFoundationAdvisedFund,
  createFoundationGrantAward,
  createFoundationGrantTranche,
  createFoundationRfpSubmission,
  createFoundationSiteVisit,
  evaluateBudgetLineVarianceGuard,
  listBilateralClarificationThreads,
  listFoundationAdvisedFunds,
  listFoundationApplicationReviews,
  listFoundationGrantAwards,
  listFoundationGrantTranches,
  listFoundationRfpSubmissions,
  listFoundationSiteVisits,
  releaseFoundationGrantTranche,
  updateFoundationGrantAward,
  updateFoundationRfpSubmission,
  updateFoundationSiteVisit,
  upsertFoundationApplicationReview,
} = await import('./foundationGmsApi');

beforeEach(() => {
  tableResponses.clear();
  mockAuthUserId = 'officer-1';
});

const SAMPLE_AWARD: FoundationGrantAward = {
  id: 'award-1',
  foundation_principal_id: 'fnd-1',
  nonprofit_id: 'np-1',
  rfp_id: 'rfp-1',
  submission_id: 'sub-1',
  advised_fund_id: 'fund-1',
  tenant_id: 'fnd-1',
  award_number: 'PHF-2026-014',
  award_title: 'Oakland Cold Chain & Youth Reading',
  award_amount_cents: 12500000,
  disbursed_cents: 6250000,
  restriction_type: 'program_restricted',
  grant_start_date: '2026-01-01',
  grant_end_date: '2026-12-31',
  status: 'active',
  agreement_signed_at: '2026-01-10T00:00:00Z',
  approved_by: 'officer-1',
  accepted_by: 'ed-1',
  reporting_requirements: [],
  source_system: 'mindlight',
  source_record_id: null,
  created_at: '2026-01-05T00:00:00Z',
  updated_at: '2026-06-01T00:00:00Z',
  deleted_at: null,
};

const SAMPLE_TRANCHE: FoundationGrantTranche = {
  id: 'tranche-1',
  award_id: 'award-1',
  foundation_principal_id: 'fnd-1',
  nonprofit_id: 'np-1',
  tenant_id: 'fnd-1',
  tranche_number: 1,
  amount_cents: 6250000,
  scheduled_date: '2026-02-01',
  disbursed_at: '2026-02-03T12:00:00Z',
  payment_method: 'ach',
  payment_reference: 'ACH-9901',
  status: 'disbursed',
  release_conditions: [],
  conditions_met_at: '2026-02-01T09:00:00Z',
  approved_by: 'officer-1',
  source_system: 'mindlight',
  source_record_id: null,
  created_at: '2026-01-15T00:00:00Z',
  updated_at: '2026-02-03T12:00:00Z',
  deleted_at: null,
};

describe('foundationGmsApi CRUD across all 7 bilateral GMS tables', () => {
  it('queries and mutates RFP submissions and application reviews', async () => {
    const bad = await createFoundationRfpSubmission({
      foundationPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      submissionTitle: '   ',
    });
    expect(bad.error?.message).toMatch(/submissionTitle is required/);

    queueResponse('foundation_rfp_submissions', { id: 'sub-1', status: 'submitted' });
    const created = await createFoundationRfpSubmission({
      foundationPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      submissionTitle: 'Youth Literacy Expansion',
      requestedAmountCents: 7500000,
      status: 'submitted',
    });
    expect(created.error).toBeNull();
    expect(created.data?.id).toBe('sub-1');

    queueResponse('foundation_rfp_submissions', [{ id: 'sub-1', status: 'submitted' }]);
    const listed = await listFoundationRfpSubmissions('fnd-1');
    expect(listed.data).toHaveLength(1);

    queueResponse('foundation_rfp_submissions', { id: 'sub-1', status: 'recommended' });
    const updated = await updateFoundationRfpSubmission('sub-1', { status: 'recommended' });
    expect(updated.data?.status).toBe('recommended');

    const badScore = await upsertFoundationApplicationReview({
      submissionId: 'sub-1',
      foundationPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      overallScore: 105,
    });
    expect(badScore.error?.message).toMatch(/between 0 and 100/);

    queueResponse('foundation_application_reviews', { id: 'rev-1', overall_score: 94 });
    const rev = await upsertFoundationApplicationReview({
      submissionId: 'sub-1',
      foundationPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      overallScore: 94,
      recommendation: 'recommend_award',
    });
    expect(rev.data?.overall_score).toBe(94);

    queueResponse('foundation_application_reviews', [{ id: 'rev-1', overall_score: 94 }]);
    const revs = await listFoundationApplicationReviews('fnd-1', 'sub-1');
    expect(revs.data).toHaveLength(1);
  });

  it('queries and mutates advised funds, awards, and tranches', async () => {
    const badRate = await createFoundationAdvisedFund({
      foundationPrincipalId: 'fnd-1',
      fundName: 'Pacific Horizon Endowment',
      spendingPolicyRate: 1.5,
    });
    expect(badRate.error?.message).toMatch(/between 0 and 1/);

    queueResponse('foundation_advised_funds', { id: 'fund-1', fund_name: 'Pacific Horizon' });
    const fund = await createFoundationAdvisedFund({
      foundationPrincipalId: 'fnd-1',
      fundName: 'Pacific Horizon',
      balanceCents: 2700000000,
      availableToGrantCents: 135000000,
      spendingPolicyRate: 0.05,
    });
    expect(fund.data?.id).toBe('fund-1');

    queueResponse('foundation_advised_funds', [{ id: 'fund-1' }]);
    expect((await listFoundationAdvisedFunds('fnd-1')).data).toHaveLength(1);

    queueResponse('foundation_grant_awards', SAMPLE_AWARD);
    const award = await createFoundationGrantAward({
      foundationPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      awardTitle: 'Oakland Cold Chain & Youth Reading',
      awardAmountCents: 12500000,
    });
    expect(award.data?.id).toBe('award-1');

    queueResponse('foundation_grant_awards', [SAMPLE_AWARD]);
    expect((await listFoundationGrantAwards('fnd-1')).data).toHaveLength(1);

    queueResponse('foundation_grant_awards', { ...SAMPLE_AWARD, status: 'active' });
    expect((await updateFoundationGrantAward('award-1', { status: 'active' })).data?.status).toBe(
      'active',
    );

    queueResponse('foundation_grant_tranches', SAMPLE_TRANCHE);
    const tranche = await createFoundationGrantTranche({
      awardId: 'award-1',
      foundationPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      trancheNumber: 1,
      amountCents: 6250000,
      scheduledDate: '2026-02-01',
    });
    expect(tranche.data?.id).toBe('tranche-1');

    queueResponse('foundation_grant_tranches', [SAMPLE_TRANCHE]);
    expect((await listFoundationGrantTranches('fnd-1', 'award-1')).data).toHaveLength(1);

    mockAuthUserId = null;
    const unauthRelease = await releaseFoundationGrantTranche({
      trancheId: 'tranche-1',
      status: 'disbursed',
    });
    expect(unauthRelease.error?.message).toMatch(/Human Program Officer authentication/);

    mockAuthUserId = 'officer-1';
    queueResponse('foundation_grant_tranches', { ...SAMPLE_TRANCHE, status: 'disbursed' });
    const released = await releaseFoundationGrantTranche({
      trancheId: 'tranche-1',
      status: 'disbursed',
      paymentReference: 'WIRE-2026-09',
    });
    expect(released.data?.status).toBe('disbursed');
  });

  it('queries and mutates site visits and bilateral clarification threads', async () => {
    queueResponse('foundation_site_visits', { id: 'visit-1', status: 'proposed' });
    const visit = await createFoundationSiteVisit({
      foundationPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      visitTitle: 'Oakland Pantry Walkthrough',
      scheduledStartAt: '2026-11-18T18:00:00Z',
    });
    expect(visit.data?.id).toBe('visit-1');

    queueResponse('foundation_site_visits', [{ id: 'visit-1' }]);
    expect((await listFoundationSiteVisits('fnd-1')).data).toHaveLength(1);

    queueResponse('foundation_site_visits', { id: 'visit-1', status: 'completed' });
    const doneVisit = await updateFoundationSiteVisit('visit-1', {
      status: 'completed',
      sharedSummary: 'Cold chain verified.',
    });
    expect(doneVisit.data?.status).toBe('completed');

    queueResponse('bilateral_clarification_threads', {
      id: 'thread-1',
      subject: 'Q4 Pantry Cold Chain Invoice',
      status: 'awaiting_nonprofit',
      messages: [],
    });
    const thread = await createBilateralClarificationThread({
      counterpartyPrincipalId: 'fnd-1',
      nonprofitId: 'np-1',
      subject: 'Q4 Pantry Cold Chain Invoice',
      topicKind: 'budget',
      initialMessageBody: 'Please attach the November utility voucher.',
    });
    expect(thread.data?.id).toBe('thread-1');

    queueResponse('bilateral_clarification_threads', [{ id: 'thread-1' }]);
    expect((await listBilateralClarificationThreads('fnd-1')).data).toHaveLength(1);

    queueResponse('bilateral_clarification_threads', {
      id: 'thread-1',
      messages: [],
      status: 'awaiting_nonprofit',
    });
    queueResponse('bilateral_clarification_threads', {
      id: 'thread-1',
      status: 'resolved',
      messages: [
        { id: 'm-1', sender_user_id: 'officer-1', sender_side: 'foundation', body: 'Verified' },
      ],
    });
    const appended = await appendBilateralClarificationMessage({
      threadId: 'thread-1',
      body: 'Voucher verified and accepted.',
      senderSide: 'foundation',
      nextStatus: 'resolved',
    });
    expect(appended.data?.status).toBe('resolved');
  });
});

describe('Foundation GMS pure calculators', () => {
  it('computes 5% qualifying payout pace and detects unmeasured assets', () => {
    const unmeasured = calculateQualifyingPayoutPace({
      averageNetInvestmentAssetsCents: 0,
      awards: [SAMPLE_AWARD],
      tranches: [SAMPLE_TRANCHE],
    });
    expect(unmeasured.measured).toBe(false);
    expect(unmeasured.status).toBe('unmeasured');
    expect(unmeasured.effectivePayoutRatePct).toBeNull();

    const ahead = calculateQualifyingPayoutPace({
      averageNetInvestmentAssetsCents: 200000000,
      awards: [SAMPLE_AWARD],
      tranches: [
        SAMPLE_TRANCHE,
        {
          ...SAMPLE_TRANCHE,
          id: 'tranche-2',
          tranche_number: 2,
          status: 'scheduled',
          amount_cents: 5000000,
        },
      ],
    });
    expect(ahead.measured).toBe(true);
    expect(ahead.requiredFloorCents).toBe(10000000);
    expect(ahead.qualifyingTotalCents).toBe(11250000);
    expect(ahead.effectivePayoutRatePct).toBe(5.6);
    expect(ahead.status).toBe('ahead');
  });

  it('flags >10% budget line variance requiring formal amendment', () => {
    const empty = evaluateBudgetLineVarianceGuard([]);
    expect(empty.measured).toBe(false);

    const clean = evaluateBudgetLineVarianceGuard([
      { categoryLabel: 'Pantry Food', approvedCents: 5000000, actualOrProposedCents: 5200000 },
      { categoryLabel: 'Program Staff', approvedCents: 4000000, actualOrProposedCents: 3880000 },
    ]);
    expect(clean.measured).toBe(true);
    expect(clean.requiresFormalAmendment).toBe(false);
    expect(clean.maxVariancePct).toBe(4);

    const flagged = evaluateBudgetLineVarianceGuard([
      { categoryLabel: 'Pantry Food', approvedCents: 5000000, actualOrProposedCents: 5900000 },
      { categoryLabel: 'Supplies', approvedCents: 1000000, actualOrProposedCents: 1050000 },
    ]);
    expect(flagged.requiresFormalAmendment).toBe(true);
    expect(flagged.flaggedCount).toBe(1);
    expect(flagged.maxVariancePct).toBe(18);
  });

  it('builds Form 990-PF Part XIV schedule rows with human-readable purposes and zero SQL slugs', () => {
    const schedule = buildForm990PfPartXivSchedule({
      awards: [SAMPLE_AWARD],
      tranches: [SAMPLE_TRANCHE],
      granteeProfiles: {
        'np-1': {
          nonprofitId: 'np-1',
          legalName: 'Oak Street Community Services',
          ein: '94-1234567',
          foundationStatus: 'PC 509(a)(1)',
        },
      },
      taxYear: 2026,
    });
    expect(schedule.rowCount).toBe(1);
    expect(schedule.totalPaidCents).toBe(6250000);
    expect(schedule.publicCharityCount).toBe(1);
    expect(schedule.rows[0]?.recipientLegalName).toBe('Oak Street Community Services');
    expect(schedule.rows[0]?.recipientEin).toBe('94-1234567');
    expect(schedule.rows[0]?.grantPurpose).toBe('Restricted program support');
    expect(schedule.rows[0]?.grantPurpose).not.toContain('_');

    const missingEin = buildForm990PfPartXivSchedule({
      awards: [SAMPLE_AWARD],
      tranches: [SAMPLE_TRANCHE],
      taxYear: 2026,
    });
    expect(missingEin.rows[0]?.recipientEin).toBe('Not recorded');
  });
});
