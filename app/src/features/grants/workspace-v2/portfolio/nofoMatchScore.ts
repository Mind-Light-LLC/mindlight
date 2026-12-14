import type { DecisionStatus } from '@api';

/** The minimum a criterion row must carry for scoring. */
export interface ScorableDecision {
  status: DecisionStatus;
}

export type MatchVerdict = 'eligible' | 'blocked' | 'needs_review' | 'unknown';

export interface MatchScore {
  /** Criteria met, as a percentage of criteria we could actually decide. */
  pct: number | null;
  passed: number;
  failed: number;
  needsReview: number;
  /** Criteria that produced a definite answer either way. The denominator. */
  decided: number;
  verdict: MatchVerdict;
}

/**
 * Score a NOFO against what we actually decided about the organization.
 *
 * THE DENOMINATOR IS THE WHOLE ARGUMENT. A criterion we could not decide is not
 * a criterion we failed, so `needs_review` rows are excluded from the fraction
 * and reported separately. Folding them in either way produces a lie: counting
 * them as passes inflates the number, counting them as failures punishes an org
 * for a gap in OUR data. The count of undecided rows travels alongside the
 * percentage so a "100%" built on two of eleven criteria cannot read as
 * confidence.
 *
 * A PERCENTAGE NEVER OVERRIDES A BLOCKER. Eligibility is not an average. One
 * failed hard criterion means not eligible however many others passed, so
 * `verdict` is derived independently and callers are expected to lead with it.
 * The percentage says how much of the checklist is met; only the verdict says
 * whether you may apply. Presenting "82% match" over a disqualifying blocker
 * would send somebody to spend a week writing an application they cannot submit,
 * which is the single most expensive mistake this screen can cause.
 *
 * With nothing decided at all the percentage is null rather than 0. Zero would
 * claim we checked and found nothing matching; null says we do not know.
 */
export function scoreNofoMatch(decisions: readonly ScorableDecision[]): MatchScore {
  let passed = 0;
  let failed = 0;
  let needsReview = 0;

  for (const decision of decisions) {
    if (decision.status === 'pass') passed += 1;
    else if (decision.status === 'fail') failed += 1;
    else needsReview += 1;
  }

  const decided = passed + failed;
  const pct = decided > 0 ? Math.round((passed / decided) * 100) : null;

  let verdict: MatchVerdict;
  if (failed > 0) verdict = 'blocked';
  else if (decided === 0) verdict = 'unknown';
  else if (needsReview > 0) verdict = 'needs_review';
  else verdict = 'eligible';

  return { pct, passed, failed, needsReview, decided, verdict };
}

/** The headline a person reads first. Never softens a blocker. */
export function verdictHeadline(score: MatchScore): string {
  switch (score.verdict) {
    case 'blocked':
      return score.failed === 1
        ? 'One requirement rules you out'
        : `${score.failed} requirements rule you out`;
    case 'eligible':
      return 'You meet every requirement we could check';
    case 'needs_review':
      return 'Eligible so far, with open questions';
    default:
      return 'We could not check this one';
  }
}

/**
 * The sentence under the headline. Always names the denominator, because the
 * percentage on its own hides how much of the checklist was actually decidable.
 */
export function verdictDetail(score: MatchScore): string {
  if (score.verdict === 'unknown') {
    return 'Nothing in this notice could be checked against your profile automatically. Open the workspace and review eligibility yourself before writing.';
  }

  const base = `${score.passed} of ${score.decided} checked requirements met`;
  if (score.needsReview === 0) return `${base}.`;
  const open =
    score.needsReview === 1
      ? '1 more needs a person to decide'
      : `${score.needsReview} more need a person to decide`;
  return `${base}, and ${open}.`;
}
