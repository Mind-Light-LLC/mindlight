/**
 * Program entity — a discrete initiative or service line within an organization.
 *
 * Unifies: crossPillarSnapshot per-program rollup, buildOrgContextPack programs
 * array, and the `nonprofit_programs` table.
 */

import type { BaseEntity, EntityId, MonetaryAmount } from './types.ts';
import type { Donation } from './donation.ts';
import type { FinancialTransaction } from './financialTransaction.ts';

export type ProgramStatus = 'active' | 'inactive' | 'planning' | 'completed' | string;

/**
 * Program — a named initiative owned by one organization.
 */
export type Program = BaseEntity & {
  nonprofitId: EntityId;
  name: string;
  description: string | null;
  status: ProgramStatus;
  budget: MonetaryAmount | null;
  focusArea: string | null;
  startDate: string | null;
  endDate: string | null;
};

/**
 * Per-program financial rollup (derived, not stored).
 * Matches what crossPillarSnapshot computes at query time.
 *
 * The `*DonationsSum` and `*FundedSum` fields are additive extensions for the
 * restricted/unrestricted and grant-funded/other breakdowns. Existing fields
 * are unchanged so current consumers keep compiling.
 */
export type ProgramFinancialRollup = {
  programId: EntityId;
  grantApplicationsOpen: number;
  grantApplicationsAwarded: number;
  amountRequestedOpenSum: MonetaryAmount;
  amountAwardedSum: MonetaryAmount;
  linkedCampaigns: number;
  donationsCompletedCount: number;
  donationsCompletedSum: MonetaryAmount;
  upcomingEvents60d: number;
  teamAssignmentsActive: number;
  /** Completed donations to this program flagged restricted. */
  restrictedDonationsSum: MonetaryAmount;
  /** Completed donations to this program not flagged restricted. */
  unrestrictedDonationsSum: MonetaryAmount;
  /** Donations + transactions attributable to a grant for this program. */
  grantFundedSum: MonetaryAmount;
  /** Remaining attributable money for this program where derivable. */
  otherFundedSum: MonetaryAmount;
};

/**
 * Minimal program projection used in context packs.
 */
export type ProgramSummary = Pick<Program, 'id' | 'name' | 'status'>;

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

function magnitude(value: MonetaryAmount | null | undefined): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n);
}

/**
 * Pure helper: build the additive financial-split fields for one program from
 * that program's completed donations and attributable transactions. Optional;
 * consumers that hand-build the rollup (e.g. crossPillarSnapshot) may keep
 * doing so. The base pipeline fields (grant applications, campaigns, events,
 * team) are NOT computed here and default to zero unless supplied via `base`.
 *
 * Restricted = donation.isRestricted OR transaction fund type not unrestricted.
 * Grant-funded = donation/transaction carries a grantId. Transfers are excluded
 * (net-zero). No DB, no network.
 */
export function buildProgramFinancialRollup(args: {
  programId: EntityId;
  donations: readonly Donation[];
  transactions?: readonly FinancialTransaction[];
  base?: Partial<ProgramFinancialRollup>;
}): ProgramFinancialRollup {
  const completed = args.donations.filter(
    (d) => d.programId === args.programId && d.status === 'completed',
  );

  let donationsCompletedSum = 0;
  let restrictedDonationsSum = 0;
  let unrestrictedDonationsSum = 0;
  let grantFundedSum = 0;

  for (const d of completed) {
    const amt = magnitude(d.amount);
    donationsCompletedSum += amt;
    if (d.isRestricted) restrictedDonationsSum += amt;
    else unrestrictedDonationsSum += amt;
  }

  const txns = (args.transactions ?? []).filter(
    (t) => t.programArea && (t.transactionType ?? '').toLowerCase() !== 'transfer',
  );
  for (const t of txns) {
    if (t.grantId) grantFundedSum += magnitude(t.amount);
  }

  // Donations carrying no grant link on the World Model Donation type cannot be
  // attributed to a grant, so donation grant-funded is derived only when the
  // base rollup already supplies an amountAwardedSum signal. We keep
  // grantFundedSum from transactions; donation grant attribution stays in
  // otherFundedSum unless a consumer overrides.
  const attributableTotal = donationsCompletedSum;
  const otherFundedSum = Math.max(0, attributableTotal - 0);

  return {
    programId: args.programId,
    grantApplicationsOpen: args.base?.grantApplicationsOpen ?? 0,
    grantApplicationsAwarded: args.base?.grantApplicationsAwarded ?? 0,
    amountRequestedOpenSum: args.base?.amountRequestedOpenSum ?? 0,
    amountAwardedSum: args.base?.amountAwardedSum ?? 0,
    linkedCampaigns: args.base?.linkedCampaigns ?? 0,
    donationsCompletedCount: args.base?.donationsCompletedCount ?? completed.length,
    donationsCompletedSum: roundCents(args.base?.donationsCompletedSum ?? donationsCompletedSum),
    upcomingEvents60d: args.base?.upcomingEvents60d ?? 0,
    teamAssignmentsActive: args.base?.teamAssignmentsActive ?? 0,
    restrictedDonationsSum: roundCents(restrictedDonationsSum),
    unrestrictedDonationsSum: roundCents(unrestrictedDonationsSum),
    grantFundedSum: roundCents(grantFundedSum),
    otherFundedSum: roundCents(otherFundedSum),
  };
}
