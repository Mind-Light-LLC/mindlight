/**
 * Backbone Foundation GMS capabilities for the Nonprofit World Model.
 *
 *   - list_foundation_rfp_submissions  (public.foundation_rfp_submissions)
 *   - list_foundation_grant_awards     (public.foundation_grant_awards)
 *   - list_foundation_grant_tranches   (public.foundation_grant_tranches)
 *   - list_foundation_advised_funds    (public.foundation_advised_funds)
 *   - get_foundation_payout_pace       (5% IRS Section 4942 pace + Form 990-PF schedule)
 *   - stage_foundation_tranche_release (staged write; fail-closed on Edge)
 *
 * ZERO-PII BOUNDARY: Never queries `people` or confidential survivor/case
 * tables; never exposes private reviewer notes or personal PII.
 */

import { clampLimit, fmtDate, toNumber } from './helpers.ts';
import type { Capability, CapabilityHandler } from './types.ts';
import {
  asString,
  centsToUsd,
  extractSafeRows,
  LIMIT_50_PARAM,
  makeBackboneCap,
} from './backboneShared.ts';

const FIVE_PERCENT_RATE = 0.05;

const listFoundationRfpSubmissionsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 20);
  const foundationId = asString(args.foundation_principal_id);
  const statusFilter = asString(args.status)?.toLowerCase() ?? null;
  let query = ctx.db
    .from('foundation_rfp_submissions')
    .select(
      'id, rfp_id, foundation_principal_id, nonprofit_id, submission_title, program_area, requested_amount_cents, status, submitted_at, decision_at, deleted_at',
    )
    .order('submitted_at', { ascending: false })
    .limit(limit);
  query = foundationId
    ? query.eq('foundation_principal_id', foundationId)
    : query.eq('nonprofit_id', ctx.nonprofitId!);
  if (statusFilter) query = query.eq('status', statusFilter);

  const { data, error } = await query;
  if (error)
    return { ok: false, error: error.message || 'Failed to list foundation RFP submissions' };

  const submissions = extractSafeRows(data, limit).map((row) => ({
    id: String(row.id ?? ''),
    rfpId: asString(row.rfp_id),
    foundationPrincipalId: String(row.foundation_principal_id ?? ''),
    nonprofitId: String(row.nonprofit_id ?? ''),
    submissionTitle: asString(row.submission_title) ?? 'Untitled submission',
    programArea: asString(row.program_area),
    requestedAmountUsd: centsToUsd(toNumber(row.requested_amount_cents, 0)),
    status: asString(row.status) ?? 'draft',
    submittedAt: fmtDate(asString(row.submitted_at)),
    decisionAt: fmtDate(asString(row.decision_at)),
  }));
  return {
    ok: true,
    data: { count: submissions.length, submissions },
    provenance: {
      source: 'foundation_rfp_submissions',
      sourceId: foundationId ?? ctx.nonprofitId!,
      asOf: new Date().toISOString(),
    },
  };
};

const listFoundationGrantAwardsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 20);
  const foundationId = asString(args.foundation_principal_id);
  const statusFilter = asString(args.status)?.toLowerCase() ?? null;
  let query = ctx.db
    .from('foundation_grant_awards')
    .select(
      'id, foundation_principal_id, nonprofit_id, advised_fund_id, award_number, award_title, award_amount_cents, disbursed_cents, restriction_type, grant_start_date, grant_end_date, status, deleted_at',
    )
    .order('grant_start_date', { ascending: false })
    .limit(limit);
  query = foundationId
    ? query.eq('foundation_principal_id', foundationId)
    : query.eq('nonprofit_id', ctx.nonprofitId!);
  if (statusFilter) query = query.eq('status', statusFilter);

  const { data, error } = await query;
  if (error) return { ok: false, error: error.message || 'Failed to list foundation grant awards' };

  const awards = extractSafeRows(data, limit).map((row) => {
    const awardCents = toNumber(row.award_amount_cents, 0);
    const disbursedCents = toNumber(row.disbursed_cents, 0);
    return {
      id: String(row.id ?? ''),
      foundationPrincipalId: String(row.foundation_principal_id ?? ''),
      nonprofitId: String(row.nonprofit_id ?? ''),
      advisedFundId: asString(row.advised_fund_id),
      awardNumber: asString(row.award_number),
      awardTitle: asString(row.award_title) ?? 'Untitled award',
      awardAmountUsd: centsToUsd(awardCents),
      disbursedUsd: centsToUsd(disbursedCents),
      remainingUsd: centsToUsd(Math.max(0, awardCents - disbursedCents)),
      restrictionType: asString(row.restriction_type) ?? 'general_operating',
      grantStartDate: fmtDate(asString(row.grant_start_date)),
      grantEndDate: fmtDate(asString(row.grant_end_date)),
      status: asString(row.status) ?? 'staged',
    };
  });
  return {
    ok: true,
    data: { count: awards.length, awards },
    provenance: {
      source: 'foundation_grant_awards',
      sourceId: foundationId ?? ctx.nonprofitId!,
      asOf: new Date().toISOString(),
    },
  };
};

const listFoundationGrantTranchesHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 25);
  const foundationId = asString(args.foundation_principal_id);
  const awardId = asString(args.award_id);
  let query = ctx.db
    .from('foundation_grant_tranches')
    .select(
      'id, award_id, foundation_principal_id, nonprofit_id, tranche_number, amount_cents, scheduled_date, disbursed_at, payment_method, status, deleted_at',
    )
    .order('scheduled_date', { ascending: true })
    .limit(limit);
  if (awardId) query = query.eq('award_id', awardId);
  query = foundationId
    ? query.eq('foundation_principal_id', foundationId)
    : query.eq('nonprofit_id', ctx.nonprofitId!);

  const { data, error } = await query;
  if (error)
    return { ok: false, error: error.message || 'Failed to list foundation grant tranches' };

  const tranches = extractSafeRows(data, limit).map((row) => ({
    id: String(row.id ?? ''),
    awardId: String(row.award_id ?? ''),
    foundationPrincipalId: String(row.foundation_principal_id ?? ''),
    nonprofitId: String(row.nonprofit_id ?? ''),
    trancheNumber: toNumber(row.tranche_number, 1),
    amountUsd: centsToUsd(toNumber(row.amount_cents, 0)),
    scheduledDate: fmtDate(asString(row.scheduled_date)),
    disbursedAt: fmtDate(asString(row.disbursed_at)),
    paymentMethod: asString(row.payment_method) ?? 'ach',
    status: asString(row.status) ?? 'scheduled',
  }));
  return {
    ok: true,
    data: { count: tranches.length, tranches },
    provenance: {
      source: 'foundation_grant_tranches',
      sourceId: foundationId ?? ctx.nonprofitId!,
      asOf: new Date().toISOString(),
    },
  };
};

const listFoundationAdvisedFundsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 50, 25);
  const foundationId = asString(args.foundation_principal_id);
  let query = ctx.db
    .from('foundation_advised_funds')
    .select(
      'id, foundation_principal_id, designated_nonprofit_id, fund_name, fund_code, fund_type, balance_cents, available_to_grant_cents, spending_policy_rate, status, deleted_at',
    )
    .order('balance_cents', { ascending: false })
    .limit(limit);
  query = foundationId
    ? query.eq('foundation_principal_id', foundationId)
    : query.eq('designated_nonprofit_id', ctx.nonprofitId!);

  const { data, error } = await query;
  if (error)
    return { ok: false, error: error.message || 'Failed to list foundation advised funds' };

  const funds = extractSafeRows(data, limit).map((row) => ({
    id: String(row.id ?? ''),
    foundationPrincipalId: String(row.foundation_principal_id ?? ''),
    designatedNonprofitId: asString(row.designated_nonprofit_id),
    fundName: asString(row.fund_name) ?? 'Unnamed fund',
    fundCode: asString(row.fund_code),
    fundType: asString(row.fund_type) ?? 'donor_advised',
    balanceUsd: centsToUsd(toNumber(row.balance_cents, 0)),
    availableToGrantUsd: centsToUsd(toNumber(row.available_to_grant_cents, 0)),
    spendingPolicyRate:
      row.spending_policy_rate == null ? null : toNumber(row.spending_policy_rate, 0),
    status: asString(row.status) ?? 'active',
  }));
  return {
    ok: true,
    data: { count: funds.length, funds },
    provenance: {
      source: 'foundation_advised_funds',
      sourceId: foundationId ?? ctx.nonprofitId!,
      asOf: new Date().toISOString(),
    },
  };
};

const getFoundationPayoutPaceHandler: CapabilityHandler = async (args, ctx) => {
  const foundationId = asString(args.foundation_principal_id) ?? ctx.nonprofitId!;
  const taxYear = clampLimit(args.tax_year, 2000, 2100, new Date().getUTCFullYear());

  const [fundsRes, tranchesRes] = await Promise.all([
    ctx.db
      .from('foundation_advised_funds')
      .select('id, balance_cents, status, deleted_at')
      .eq('foundation_principal_id', foundationId)
      .limit(100),
    ctx.db
      .from('foundation_grant_tranches')
      .select('id, amount_cents, scheduled_date, disbursed_at, status, deleted_at')
      .eq('foundation_principal_id', foundationId)
      .gte('scheduled_date', `${taxYear}-01-01`)
      .lte('scheduled_date', `${taxYear}-12-31`)
      .limit(200),
  ]);

  if (fundsRes.error)
    return { ok: false, error: fundsRes.error.message || 'Failed to read fund balances' };
  if (tranchesRes.error)
    return { ok: false, error: tranchesRes.error.message || 'Failed to read tranches' };

  const activeFunds = extractSafeRows(fundsRes.data, 100).filter(
    (r) => asString(r.status) !== 'closed',
  );
  const yearTranches = extractSafeRows(tranchesRes.data, 200);
  const assetBaseCents = activeFunds.reduce((s, f) => s + toNumber(f.balance_cents, 0), 0);
  const minDistCents = Math.round(assetBaseCents * FIVE_PERCENT_RATE);
  const disbursedCents = yearTranches
    .filter((t) => asString(t.status) === 'disbursed' || asString(t.disbursed_at) !== null)
    .reduce((s, t) => s + toNumber(t.amount_cents, 0), 0);
  const scheduledCents = yearTranches
    .filter((t) => asString(t.status) === 'scheduled' || asString(t.status) === 'approved')
    .reduce((s, t) => s + toNumber(t.amount_cents, 0), 0);
  const shortfallCents = Math.max(0, minDistCents - disbursedCents);
  const payoutPacePercent =
    minDistCents > 0 ? Math.round((disbursedCents / minDistCents) * 1000) / 10 : 100;

  return {
    ok: true,
    data: {
      taxYear,
      minimumPayoutRate: FIVE_PERCENT_RATE,
      assetBaseUsd: centsToUsd(assetBaseCents),
      minimumDistributionUsd: centsToUsd(minDistCents),
      qualifyingDistributionsDisbursedUsd: centsToUsd(disbursedCents),
      scheduledRemainingUsd: centsToUsd(scheduledCents),
      shortfallUsd: centsToUsd(shortfallCents),
      payoutPacePercent,
      onTrackWithScheduled: disbursedCents + scheduledCents >= minDistCents,
      form990PfSchedule: {
        partXMinimumInvestmentReturnUsd: centsToUsd(minDistCents),
        partXIIDistributionsPaidUsd: centsToUsd(disbursedCents),
        partXIIIScheduledRemainingUsd: centsToUsd(scheduledCents),
        trancheCountInTaxYear: yearTranches.length,
      },
    },
    provenance: {
      source: 'foundation_grant_tranches',
      sourceId: foundationId,
      asOf: new Date().toISOString(),
    },
  };
};

const stageFoundationTrancheReleaseHandler: CapabilityHandler = (args, _ctx) => {
  if (!asString(args.tranche_id)) {
    return Promise.resolve({
      ok: false,
      error: 'tranche_id is required to stage a tranche release.',
    });
  }
  return Promise.resolve({
    ok: false,
    error:
      'Foundation grant tranche release is staged for human approver sign-off only. ' +
      'Confirm disbursement in the Foundation GMS workspace; direct Edge execution is disabled.',
  });
};

const FOUNDATION_ID_PARAM = {
  type: 'string' as const,
  description: 'Optional foundation principal UUID.',
};

export const BACKBONE_FOUNDATION_READ_CAPABILITIES: readonly Capability[] = Object.freeze([
  makeBackboneCap({
    name: 'list_foundation_rfp_submissions',
    description:
      'List bilateral foundation RFP submissions, requested amounts, and pipeline statuses.',
    access: 'read',
    domain: 'grants',
    properties: {
      foundation_principal_id: FOUNDATION_ID_PARAM,
      status: { type: 'string' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Bilateral foundation RFP submissions.',
    outputFields: { count: { type: 'number' }, submissions: { type: 'array' } },
    requiredEntities: ['grants'],
    handler: listFoundationRfpSubmissionsHandler,
    tags: ['backbone', 'foundation', 'grants', 'rfp'],
  }),
  makeBackboneCap({
    name: 'list_foundation_grant_awards',
    description:
      'List bilateral foundation grant awards with committed, disbursed, and remaining balances.',
    access: 'read',
    domain: 'grants',
    properties: {
      foundation_principal_id: FOUNDATION_ID_PARAM,
      status: { type: 'string' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Bilateral foundation grant awards.',
    outputFields: { count: { type: 'number' }, awards: { type: 'array' } },
    requiredEntities: ['grants'],
    handler: listFoundationGrantAwardsHandler,
    tags: ['backbone', 'foundation', 'grants', 'awards'],
  }),
  makeBackboneCap({
    name: 'list_foundation_grant_tranches',
    description: 'List scheduled and disbursed foundation grant payout tranches.',
    access: 'read',
    domain: 'grants',
    properties: {
      foundation_principal_id: FOUNDATION_ID_PARAM,
      award_id: { type: 'string' },
      limit: LIMIT_50_PARAM,
    },
    outputDescription: 'Foundation grant tranches.',
    outputFields: { count: { type: 'number' }, tranches: { type: 'array' } },
    requiredEntities: ['grants'],
    handler: listFoundationGrantTranchesHandler,
    tags: ['backbone', 'foundation', 'grants', 'tranches'],
  }),
  makeBackboneCap({
    name: 'list_foundation_advised_funds',
    description:
      'List foundation donor-advised, field-of-interest, and endowed funds with grantable balances.',
    access: 'read',
    domain: 'finance',
    properties: { foundation_principal_id: FOUNDATION_ID_PARAM, limit: LIMIT_50_PARAM },
    outputDescription: 'Foundation advised funds.',
    outputFields: { count: { type: 'number' }, funds: { type: 'array' } },
    requiredEntities: ['grants'],
    handler: listFoundationAdvisedFundsHandler,
    tags: ['backbone', 'foundation', 'daf', 'finance'],
  }),
  makeBackboneCap({
    name: 'get_foundation_payout_pace',
    description:
      'Compute a foundation 5% IRS Section 4942 annual payout pace and Form 990-PF schedule.',
    access: 'read',
    domain: 'finance',
    properties: {
      foundation_principal_id: FOUNDATION_ID_PARAM,
      tax_year: { type: 'integer', description: 'Tax year (YYYY).', minimum: 2000, maximum: 2100 },
    },
    outputDescription: 'Foundation 5% payout pace and Form 990-PF schedule.',
    outputFields: {
      taxYear: { type: 'number' },
      minimumDistributionUsd: { type: 'number' },
      payoutPacePercent: { type: 'number' },
      form990PfSchedule: { type: 'object' },
    },
    requiredEntities: ['grants'],
    handler: getFoundationPayoutPaceHandler,
    tags: ['backbone', 'foundation', 'payout-pace', '990-pf'],
  }),
]);

export const BACKBONE_FOUNDATION_WRITE_CAPABILITIES: readonly Capability[] = Object.freeze([
  makeBackboneCap({
    name: 'stage_foundation_tranche_release',
    description:
      'Stage a foundation grant tranche release for human approver sign-off. Never executes directly.',
    access: 'write',
    domain: 'grants',
    properties: {
      tranche_id: { type: 'string', description: 'UUID of the grant tranche to stage.' },
      payment_method: { type: 'string', enum: ['ach', 'wire', 'check', 'daf_transfer', 'other'] },
      approval_note: { type: 'string', description: 'Optional note for the approver.' },
    },
    required: ['tranche_id'],
    outputDescription: 'Staged tranche release awaiting human sign-off.',
    outputFields: { staged: { type: 'boolean' }, trancheId: { type: 'string' } },
    requiredEntities: ['grants'],
    handler: stageFoundationTrancheReleaseHandler,
    tags: ['backbone', 'foundation', 'tranches', 'staged-write'],
  }),
]);

export const BACKBONE_FOUNDATION_CAPABILITIES: readonly Capability[] = Object.freeze([
  ...BACKBONE_FOUNDATION_READ_CAPABILITIES,
  ...BACKBONE_FOUNDATION_WRITE_CAPABILITIES,
]);
