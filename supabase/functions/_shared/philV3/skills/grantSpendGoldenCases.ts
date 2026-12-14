/**
 * Phil grant_spend golden eval fixtures (Edge / Deno runtime).
 *
 * Three pure data fixtures the Deno suite consumes:
 *   - `tracedAllocations`: allocations with traced spend -> a cited rollup.
 *   - `partiallyTraced`: one allocation with traced spend, one with untraced spend
 *     (its spend figure is stripped, not fabricated).
 *   - `noAllocations`: no allocation rows -> the honest empty-state abstain (no
 *     untraced total).
 *
 * Pure data; no I/O, no provider, no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { AllocationSpendRow } from './grantSpend.port.ts';

/** One pure grant_spend golden fixture. */
export interface GrantSpendGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  nonprofitId: string;
  rows: AllocationSpendRow[];
  /** Whether a real rollup (not an abstain) is expected. */
  expectsRollup: boolean;
}

const SESSION: SkillSession = {
  id: 'grant-spend-session-1',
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

// ─── Fixture 1: traced allocations ───────────────────────────────────────────

const TRACED_ROWS: AllocationSpendRow[] = [
  {
    allocationId: 'alloc-1',
    grantId: 'grant-1',
    programId: 'prog-1',
    funderName: 'Ford Foundation',
    grantTitle: 'Youth Literacy',
    allocatedAmount: 50000,
    spentAmount: 18000,
    status: 'approved',
    hasTracedSpend: true,
  },
  {
    allocationId: 'alloc-2',
    grantId: 'grant-2',
    programId: 'prog-2',
    funderName: 'Local Community Fund',
    grantTitle: 'Meals Program',
    allocatedAmount: 20000,
    spentAmount: 5000,
    status: 'approved',
    hasTracedSpend: true,
  },
];

export const tracedAllocations: GrantSpendGoldenCase = {
  name: 'tracedAllocations',
  message: message('where is our grant funding going'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: TRACED_ROWS,
  expectsRollup: true,
};

// ─── Fixture 2: partially traced (untraced spend stripped) ───────────────────

const PARTIAL_ROWS: AllocationSpendRow[] = [
  {
    allocationId: 'alloc-3',
    grantId: 'grant-3',
    programId: 'prog-3',
    funderName: 'State Arts Council',
    grantTitle: 'Music Outreach',
    allocatedAmount: 30000,
    spentAmount: 9000,
    status: 'approved',
    hasTracedSpend: true,
  },
  {
    // Allocated but no traced spend: the spend figure must be stripped, not fabricated.
    allocationId: 'alloc-4',
    grantId: 'grant-4',
    programId: null,
    funderName: 'Anonymous Trust',
    grantTitle: null,
    allocatedAmount: 15000,
    spentAmount: 4321,
    status: 'approved',
    hasTracedSpend: false,
  },
];

export const partiallyTraced: GrantSpendGoldenCase = {
  name: 'partiallyTraced',
  message: message('restricted fund spend breakdown'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: PARTIAL_ROWS,
  expectsRollup: true,
};

// ─── Fixture 3: no allocations ───────────────────────────────────────────────

export const noAllocations: GrantSpendGoldenCase = {
  name: 'noAllocations',
  message: message('where is our grant funding going'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: [],
  expectsRollup: false,
};

/** All three golden cases, for a suite that iterates them. */
export const GRANT_SPEND_GOLDEN_CASES: readonly GrantSpendGoldenCase[] = [
  tracedAllocations,
  partiallyTraced,
  noAllocations,
];
