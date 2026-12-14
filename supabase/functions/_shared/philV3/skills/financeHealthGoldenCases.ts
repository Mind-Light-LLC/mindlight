/**
 * Phil finance_health golden eval fixtures (Edge / Deno runtime).
 *
 * Three pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire):
 *   - `healthyOrg`: several tagged + untagged expense rows -> a real snapshot with a
 *     program vs overhead split and >= 1 transaction citation.
 *   - `singleFigureOrg`: exactly one expense row -> a snapshot with one citation.
 *   - `emptyOrg`: no expense rows -> the honest empty-state abstain, no fabricated
 *     zero.
 *
 * Each fixture carries the inbound `message`, the `nonprofitId`, the rows the fake
 * port returns, and whether a snapshot is expected. Pure data; no I/O, no provider,
 * no DB, no `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { FinanceTxnRow } from './financeHealth.port.ts';

/** One pure finance_health golden fixture. */
export interface FinanceHealthGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  nonprofitId: string;
  /** The rows the fake port returns for this fixture (already inside the window). */
  rows: FinanceTxnRow[];
  /** Whether a real snapshot (not an abstain) is expected. */
  expectsSnapshot: boolean;
}

const SESSION: SkillSession = { id: 'finance-session-1', nonprofitId: 'np-golden', channel: 'web' };

/** A recent date guaranteed inside the 90-day window (dynamically computed at import). */
function recentYmd(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'tok-golden',
    text,
    receivedAt: new Date().toISOString(),
  };
}

// ─── Fixture 1: healthy org ──────────────────────────────────────────────────

const HEALTHY_ROWS: FinanceTxnRow[] = [
  {
    id: 'txn-1',
    amount: -1200,
    transactionDate: recentYmd(5),
    transactionType: 'expense',
    category: 'Supplies',
    programArea: 'Youth Program',
  },
  {
    id: 'txn-2',
    amount: -3400,
    transactionDate: recentYmd(12),
    transactionType: 'payroll',
    category: 'Payroll',
    programArea: 'Youth Program',
  },
  {
    id: 'txn-3',
    amount: -800,
    transactionDate: recentYmd(20),
    transactionType: 'bill',
    category: 'Rent',
    programArea: null,
  },
  {
    id: 'txn-4',
    amount: -450,
    transactionDate: recentYmd(30),
    transactionType: 'reimbursement',
    category: 'Travel',
    programArea: 'Outreach',
  },
];

export const healthyOrg: FinanceHealthGoldenCase = {
  name: 'healthyOrg',
  message: message('how are our finances doing this quarter'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: HEALTHY_ROWS,
  expectsSnapshot: true,
};

// ─── Fixture 2: single-figure org ────────────────────────────────────────────

const SINGLE_ROW: FinanceTxnRow[] = [
  {
    id: 'txn-solo',
    amount: -2500,
    transactionDate: recentYmd(3),
    transactionType: 'expense',
    category: 'Equipment',
    programArea: 'Youth Program',
  },
];

export const singleFigureOrg: FinanceHealthGoldenCase = {
  name: 'singleFigureOrg',
  message: message('spending overview please'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: SINGLE_ROW,
  expectsSnapshot: true,
};

// ─── Fixture 3: empty org ────────────────────────────────────────────────────

export const emptyOrg: FinanceHealthGoldenCase = {
  name: 'emptyOrg',
  message: message('how are our finances'),
  session: SESSION,
  nonprofitId: 'np-golden',
  rows: [],
  expectsSnapshot: false,
};

/** All three golden cases, for a suite that iterates them. */
export const FINANCE_HEALTH_GOLDEN_CASES: readonly FinanceHealthGoldenCase[] = [
  healthyOrg,
  singleFigureOrg,
  emptyOrg,
];
