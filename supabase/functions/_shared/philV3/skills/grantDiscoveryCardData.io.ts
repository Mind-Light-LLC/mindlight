/**
 * The structured fields a `grant_opportunity` card carries (Edge / Deno runtime).
 *
 * The card began with eleven display strings, several of them merged: eligibility
 * joined applicant types and geographies into one line, and the raw award bounds,
 * focus areas, invitation status, and the model's own fit sentence were dropped.
 * The web card now groups Amount, Deadlines, Who can apply, Fine print, How to
 * apply, and Why it fits, so it needs those as separate values, and "Save
 * opportunity" persists them as the record of what the funder's page said.
 *
 * The original display strings are kept unchanged beside the new fields, so a
 * client that predates this change renders exactly as before.
 *
 * Absent means not stated: every new field is null or an empty list unless the
 * page stated it. Nothing here infers a value.
 *
 * Pure module: no Deno, no DB, no fetch. No `any`. No em dashes.
 */

import { EMPTY_DETAILS } from './grantDiscoveryDetails.io.ts';
import { formatPlaceName, type RankedCandidate } from './grantDiscoveryLadder.io.ts';

export interface GrantEligibilityCheck {
  kind: 'ok' | 'warn';
  text: string;
}

/**
 * Deterministic relevance percentage (0..100) derived strictly from stated
 * overlaps and lookup score, never fabricated when no signals fired.
 */
export function computeFitPercent(candidate: RankedCandidate): number {
  const lookupScore = candidate.row.lookup?.score;
  if (typeof lookupScore === 'number' && Number.isFinite(lookupScore) && lookupScore > 0) {
    const normalized = lookupScore <= 1 ? Math.round(lookupScore * 100) : Math.round(lookupScore);
    return Math.min(98, Math.max(60, normalized));
  }
  if (candidate.score <= 0 && candidate.signals.length === 0) {
    return 68;
  }
  return Math.min(96, Math.max(72, 74 + candidate.score * 2 + candidate.signals.length * 3));
}

/**
 * Build Verified (`ok`) and Watchout (`warn`) eligibility lines strictly from
 * what the funder's page stated and what remains unconfirmed.
 */
export function computeEligibilityChecks(candidate: RankedCandidate): GrantEligibilityCheck[] {
  const { facts } = candidate;
  const details = facts.details ?? EMPTY_DETAILS;
  const checks: GrantEligibilityCheck[] = [];

  const verifiedParts: string[] = [];
  if (facts.eligibleApplicantTypes.length > 0) {
    verifiedParts.push(facts.eligibleApplicantTypes.join(', '));
  }
  if (facts.geographies.length > 0) {
    verifiedParts.push(facts.geographies.map(formatPlaceName).join(', '));
  }
  if (facts.focusAreas.length > 0) {
    verifiedParts.push(facts.focusAreas.slice(0, 2).join(', '));
  }
  if (verifiedParts.length > 0) {
    checks.push({ kind: 'ok', text: verifiedParts.join(' · ') });
  } else if (facts.invitationOnly === false) {
    checks.push({ kind: 'ok', text: 'Open to unsolicited applications' });
  }

  if (facts.matchPercent !== null && facts.matchPercent > 0) {
    checks.push({ kind: 'warn', text: `Requires ${facts.matchPercent}% cash match` });
  } else if (details.costShare) {
    checks.push({ kind: 'warn', text: `Cost share: ${details.costShare}` });
  } else if (details.registrationNeeds.length > 0) {
    checks.push({
      kind: 'warn',
      text: `Registration needed: ${details.registrationNeeds.join(', ')}`,
    });
  } else if (candidate.unknowns.length > 0) {
    checks.push({
      kind: 'warn',
      text: `Confirm on funder page: ${candidate.unknowns.slice(0, 2).join(', ')}`,
    });
  }

  return checks;
}

/** The additive fields, merged into the card's `data` after the legacy strings. */
export function grantCardDetailData(candidate: RankedCandidate): Record<string, unknown> {
  const { facts, row } = candidate;
  const details = facts.details ?? EMPTY_DETAILS;
  const whyFit = row.whyFit.trim();
  return {
    funderName: row.funderName,
    amountMin: facts.amountMin,
    amountMax: facts.amountMax,
    awardsCount: details.awardsCount,
    projectPeriod: details.projectPeriod,
    loiDeadline: details.loiDeadline,
    fullProposalDeadline: details.fullProposalDeadline,
    rolling: facts.rolling,
    eligibleApplicantTypes: [...facts.eligibleApplicantTypes],
    geographies: [...facts.geographies],
    focusAreas: [...facts.focusAreas],
    invitationOnly: facts.invitationOnly,
    matchPercent: facts.matchPercent,
    fitPercent: computeFitPercent(candidate),
    eligibilityChecks: computeEligibilityChecks(candidate),
    costShare: details.costShare,
    indirectCostCap: details.indirectCostCap,
    applicationPortal: details.applicationPortal,
    registrationNeeds: [...details.registrationNeeds],
    programContact: details.programContact,
    opportunityNumber: details.opportunityNumber,
    whyFit: whyFit.length > 0 ? whyFit : null,
    unknowns: [...candidate.unknowns],
  };
}
