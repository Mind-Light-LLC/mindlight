/**
 * Phil functional_expense golden eval fixtures (Edge / Deno runtime).
 *
 * Three pure data fixtures the Deno suite consumes:
 *   - `fullyTagged`: expense rows all tagged with a function_type -> a cited split.
 *   - `lowCoverage`: mostly-untagged expenses -> the honest low-coverage state (no
 *     75/15/10 fallback, no extrapolated split).
 *   - `emptyOrg`: no expenses -> the honest empty-state abstain.
 *
 * Pure data; no I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { FunctionalTxnRow } from './functionalExpense.port.ts';

/** One pure functional_expense golden fixture. */
export interface FunctionalExpenseGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  nonprofitId: string;
  rows: FunctionalTxnRow[];
  /** Expected outcome: a full split, the low-coverage state, or the empty abstain. */
  expected: 'split' | 'low_coverage' | 'empty';
}

const SESSION: SkillSession = {
  id: 'functional-session-1',
  nonprofitId: 'np-golden',
  channel: 'web',
};

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'tok-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

// ─── Fixture 1: fully tagged ─────────────────────────────────────────────────

const FULLY_TAGGED_ROWS: FunctionalTxnRow[] = [
  { id: 'f-1', amount: -6000, functionType: 'program', transactionType: 'expense' },
  { id: 'f-2', amount: -2000, functionType: 'program', transactionType: 'payroll' },
  { id: 'f-3', amount: -1500, functionType: 'management', transactionType: 'bill' },
  { id: 'f-4', amount: -500, functionType: 'fundraising', transactionType: 'expense' },
];

export const fullyTagged: FunctionalExpenseGoldenCase = {
  name: 'fullyTagged',
  message: message('are we ready for the 990'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: FULLY_TAGGED_ROWS,
  expected: 'split',
};

// ─── Fixture 2: low coverage (mostly untagged) ───────────────────────────────

const LOW_COVERAGE_ROWS: FunctionalTxnRow[] = [
  { id: 'l-1', amount: -1000, functionType: 'program', transactionType: 'expense' },
  { id: 'l-2', amount: -4000, functionType: null, transactionType: 'expense' },
  { id: 'l-3', amount: -3000, functionType: null, transactionType: 'bill' },
];

export const lowCoverage: FunctionalExpenseGoldenCase = {
  name: 'lowCoverage',
  message: message('functional expense split please'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: LOW_COVERAGE_ROWS,
  expected: 'low_coverage',
};

// ─── Fixture 3: empty org ────────────────────────────────────────────────────

export const emptyOrg: FunctionalExpenseGoldenCase = {
  name: 'emptyOrg',
  message: message('are we ready for the 990'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: [],
  expected: 'empty',
};

/** All three golden cases, for a suite that iterates them. */
export const FUNCTIONAL_EXPENSE_GOLDEN_CASES: readonly FunctionalExpenseGoldenCase[] = [
  fullyTagged,
  lowCoverage,
  emptyOrg,
];
