/**
 * Pure compliance and financial calculators for Foundation Live Bilateral GMS.
 * Covers: (1) IRS 5% qualifying payout pace, (2) >10% budget line variance guard,
 * and (3) Form 990-PF Part XIV grant schedule rows.
 * Zero `any`, zero em dashes.
 */
import type {
  BudgetLineItemInput,
  BudgetLineVarianceItem,
  BudgetLineVarianceResult,
  Form990PfPartXivRow,
  Form990PfPartXivSchedule,
  FoundationGrantAward,
  FoundationGrantRestrictionType,
  FoundationGrantTranche,
  GranteeTaxProfile,
  QualifyingPayoutPaceInput,
  QualifyingPayoutPaceResult,
} from './foundationGmsTypes';

const RESTRICTION_PURPOSE_LABELS: Readonly<Record<FoundationGrantRestrictionType, string>> = {
  general_operating: 'General operating support',
  program_restricted: 'Restricted program support',
  capital: 'Capital facilities and equipment',
  capacity_building: 'Organizational capacity building',
  endowment: 'Endowment contribution',
  fiscal_sponsorship: 'Fiscally sponsored charitable project',
};

const DISBURSED_TRANCHE_STATUSES = new Set(['disbursed', 'reconciled']);
const SCHEDULED_TRANCHE_STATUSES = new Set([
  'scheduled',
  'pending_conditions',
  'ready_for_release',
]);

export function formatRestrictionPurposeLabel(restriction: FoundationGrantRestrictionType): string {
  return RESTRICTION_PURPOSE_LABELS[restriction] ?? 'Charitable program support';
}

/**
 * Computes IRS Form 990-PF 5% minimum qualifying distribution pace.
 * Returns `measured: false` when average net investment assets are unknown or zero
 * (and no advised fund balances provide an asset base).
 */
export function calculateQualifyingPayoutPace(
  input: QualifyingPayoutPaceInput,
): QualifyingPayoutPaceResult {
  const targetRatePct = input.targetRatePct ?? 5.0;
  const fundAssetFallback = (input.advisedFunds ?? [])
    .filter((f) => f.status === 'active')
    .reduce((sum, f) => sum + Math.max(0, f.balance_cents), 0);

  const assetBaseCents =
    input.averageNetInvestmentAssetsCents > 0
      ? input.averageNetInvestmentAssetsCents
      : fundAssetFallback;

  const activeAwards = input.awards.filter((a) => a.status !== 'cancelled');
  const committedCents = activeAwards.reduce(
    (sum, a) => sum + Math.max(0, a.award_amount_cents),
    0,
  );

  const trancheDisbursedCents = input.tranches
    .filter((t) => DISBURSED_TRANCHE_STATUSES.has(t.status))
    .reduce((sum, t) => sum + Math.max(0, t.amount_cents), 0);

  const awardDisbursedCents = activeAwards.reduce(
    (sum, a) => sum + Math.max(0, a.disbursed_cents),
    0,
  );
  const disbursedCents = Math.max(trancheDisbursedCents, awardDisbursedCents);

  const scheduledCents = input.tranches
    .filter((t) => SCHEDULED_TRANCHE_STATUSES.has(t.status))
    .reduce((sum, t) => sum + Math.max(0, t.amount_cents), 0);

  const qualifyingTotalCents = disbursedCents + scheduledCents;

  if (assetBaseCents <= 0 || targetRatePct <= 0) {
    return {
      measured: false,
      targetRatePct,
      requiredFloorCents: 0,
      disbursedCents,
      scheduledCents,
      committedCents,
      qualifyingTotalCents,
      effectivePayoutRatePct: null,
      floorCoveragePct: null,
      surplusOrShortfallCents: 0,
      status: 'unmeasured',
    };
  }

  const requiredFloorCents = Math.round((assetBaseCents * targetRatePct) / 100);
  const effectivePayoutRatePct =
    Math.round((qualifyingTotalCents / assetBaseCents) * 100 * 10) / 10;
  const floorCoveragePct =
    requiredFloorCents > 0
      ? Math.round((qualifyingTotalCents / requiredFloorCents) * 100 * 10) / 10
      : 100;
  const surplusOrShortfallCents = qualifyingTotalCents - requiredFloorCents;

  let status: QualifyingPayoutPaceResult['status'] = 'behind';
  if (effectivePayoutRatePct >= targetRatePct) status = 'ahead';
  else if (floorCoveragePct >= 85) status = 'on_track';

  return {
    measured: true,
    targetRatePct,
    requiredFloorCents,
    disbursedCents,
    scheduledCents,
    committedCents,
    qualifyingTotalCents,
    effectivePayoutRatePct,
    floorCoveragePct,
    surplusOrShortfallCents,
    status,
  };
}

/**
 * Evaluates grantee budget line items against the >10% variance guard.
 * Any line item whose absolute variance exceeds `thresholdPct` (default 10%)
 * triggers `requiresFormalAmendment: true`.
 */
export function evaluateBudgetLineVarianceGuard(
  lines: readonly BudgetLineItemInput[],
  thresholdPct = 10,
): BudgetLineVarianceResult {
  if (lines.length === 0) {
    return {
      measured: false,
      thresholdPct,
      maxVariancePct: null,
      requiresFormalAmendment: false,
      flaggedCount: 0,
      lines: [],
    };
  }

  const evaluated: BudgetLineVarianceItem[] = lines.map((line) => {
    const approved = Math.max(0, line.approvedCents);
    const actual = Math.max(0, line.actualOrProposedCents);
    const deltaCents = actual - approved;
    let rawPct = 0;
    if (approved > 0) {
      rawPct = (Math.abs(deltaCents) / approved) * 100;
    } else if (actual > 0) {
      rawPct = 100;
    }
    const variancePct = Math.round(rawPct * 10) / 10;
    const exceedsThreshold = variancePct > thresholdPct;

    return {
      categoryLabel: line.categoryLabel.trim() || 'Program line item',
      approvedCents: approved,
      actualOrProposedCents: actual,
      deltaCents,
      variancePct,
      exceedsThreshold,
    };
  });

  const maxVariancePct = evaluated.reduce(
    (max, item) => (item.variancePct > max ? item.variancePct : max),
    0,
  );
  const flaggedCount = evaluated.filter((item) => item.exceedsThreshold).length;

  return {
    measured: true,
    thresholdPct,
    maxVariancePct,
    requiresFormalAmendment: flaggedCount > 0,
    flaggedCount,
    lines: evaluated,
  };
}

function parseYear(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const year = Number.parseInt(isoDate.slice(0, 4), 10);
  return Number.isFinite(year) ? year : null;
}

/**
 * Builds IRS Form 990-PF Part XIV (Grants and Contributions Paid During the Year)
 * schedule rows from live awards, disbursed tranches, and grantee tax profiles.
 */
export function buildForm990PfPartXivSchedule(input: {
  awards: readonly FoundationGrantAward[];
  tranches: readonly FoundationGrantTranche[];
  granteeProfiles?: Readonly<Record<string, GranteeTaxProfile>>;
  taxYear?: number | null;
}): Form990PfPartXivSchedule {
  const { awards, tranches, granteeProfiles = {}, taxYear = null } = input;
  const paidByAward = new Map<string, number>();

  for (const tranche of tranches) {
    if (!DISBURSED_TRANCHE_STATUSES.has(tranche.status)) continue;
    const trancheYear = parseYear(tranche.disbursed_at ?? tranche.scheduled_date);
    if (taxYear !== null && trancheYear !== taxYear) continue;
    const prev = paidByAward.get(tranche.award_id) ?? 0;
    paidByAward.set(tranche.award_id, prev + Math.max(0, tranche.amount_cents));
  }

  const rows: Form990PfPartXivRow[] = [];
  let publicCharityCount = 0;
  let expenditureResponsibilityCount = 0;

  for (const award of awards) {
    if (award.status === 'cancelled') continue;
    const tranchePaid = paidByAward.get(award.id) ?? 0;
    const awardYear = parseYear(award.agreement_signed_at ?? award.grant_start_date);
    const fallbackPaid =
      tranchePaid === 0 && (taxYear === null || awardYear === taxYear)
        ? Math.max(0, award.disbursed_cents)
        : 0;
    const paidAmountCents = tranchePaid > 0 ? tranchePaid : fallbackPaid;
    if (paidAmountCents <= 0) continue;

    const profile = granteeProfiles[award.nonprofit_id];
    const foundationStatus = profile?.foundationStatus?.trim() || 'PC 509(a)(1)';
    if (foundationStatus.toUpperCase().includes('PC')) publicCharityCount += 1;
    else expenditureResponsibilityCount += 1;

    rows.push({
      awardId: award.id,
      nonprofitId: award.nonprofit_id,
      recipientLegalName: profile?.legalName?.trim() || award.award_title,
      recipientEin: profile?.ein?.trim() || 'Not recorded',
      foundationStatus,
      grantPurpose: formatRestrictionPurposeLabel(award.restriction_type),
      paidAmountCents,
      awardNumber: award.award_number?.trim() || 'Not recorded',
      taxYear,
    });
  }

  rows.sort((a, b) => b.paidAmountCents - a.paidAmountCents);
  const totalPaidCents = rows.reduce((sum, r) => sum + r.paidAmountCents, 0);

  return {
    taxYear,
    rowCount: rows.length,
    totalPaidCents,
    publicCharityCount,
    expenditureResponsibilityCount,
    rows,
  };
}
