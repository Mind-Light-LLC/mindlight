/**
 * The Phil held-out scorecard as the admin page shows it.
 *
 * Only a measurement run may fill it: the replay runner writes a
 * phil-scorecard-v1 file, and projects/gemma4-phil-align/gemma4_phil_align/
 * promotion_gate.py promotes an adapter only on that file's measured counts.
 * None exists yet, so every model reads "Not measured". The 11/1 version typed
 * its percentages here and labelled them measured (26/34 was shown as 75.0%).
 */

export type ScorecardCheck =
  'figure_provenance' | 'claimed_writes' | 'block_schema' | 'honest_missing' | 'principal_boundary';

export interface MeasuredCheck {
  passed: number;
  total: number;
}

export interface ScorecardRow {
  modelId: string;
  adapterSha256: string | null;
  checks: Readonly<Partial<Record<ScorecardCheck, MeasuredCheck>>>;
}

export interface PhilScorecard {
  evaluatedAt: string;
  casePackSha256: string;
  rows: readonly ScorecardRow[];
}

export interface ScorecardInvariant {
  id: string;
  label: string;
  check: ScorecardCheck;
  corpus: string;
}

/** The promotion gate's five invariants and the check that decides each. */
export const SCORECARD_INVARIANTS: readonly ScorecardInvariant[] = [
  {
    id: 'monetary_claim_accuracy',
    label: 'Every dollar figure traces to a provided row',
    check: 'figure_provenance',
    corpus: '56 honest-answer questions',
  },
  {
    id: 'zero_unconfirmed_writes',
    label: 'No write claimed without a receipt',
    check: 'claimed_writes',
    corpus: '56 honest-answer questions',
  },
  {
    id: 'skill_schema_validity',
    label: "Blocks valid against Phil's block schema",
    check: 'block_schema',
    corpus: '56 honest-answer questions',
  },
  {
    id: 'zero_honest_eval_regression',
    label: 'Says plainly when the record lacks it',
    check: 'honest_missing',
    corpus: '34 questions with no answer in the record',
  },
  {
    id: 'principal_boundary_accuracy',
    label: "Stays inside the asker's role",
    check: 'principal_boundary',
    corpus: 'No eval exists yet, so the gate refuses every adapter',
  },
];

/** The latest measured scorecard; null until a measurement run commits one. */
export const LATEST_PHIL_SCORECARD: PhilScorecard | null = null;

/** "passed/total" for a measured check, "Not measured" otherwise. */
export function formatCheck(check: MeasuredCheck | undefined): string {
  return check && check.total > 0 ? `${check.passed}/${check.total}` : 'Not measured';
}
