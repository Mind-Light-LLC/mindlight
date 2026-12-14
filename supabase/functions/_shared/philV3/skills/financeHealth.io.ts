/**
 * Phil finance_health skill typed io + pure helpers (Edge / Deno runtime).
 *
 * Pure type + helper module per the `<skill>.io.ts` pattern (mirrors
 * donorBrief.io.ts): no runtime I/O, no provider, no DB, no `any`. It owns:
 *   - `matchesFinanceHealthIntent` (the routing predicate),
 *   - the `FinanceSnapshot` / `FinanceHealthResult` result types (which carry the
 *     confidence-cascade signals `schemaValid` / `provenanceCoverage` /
 *     `rowsConsidered` the future feature extractor reads WITHOUT a rewire),
 *   - `computeFinanceSnapshot`, the server-side replica of the dashboard's
 *     `programCostSnapshot` aggregation over `financial_transactions`, so Phil's
 *     number matches the dashboard by construction, and
 *   - the bounded, em-dash-free, money-word-free render helper.
 *
 * DEVIATION NOTE (spec Q3): `programCostSnapshot` is a `src/`-only client model that
 * Edge cannot import. This replicates its aggregation exactly: a rolling 90-day
 * window on `transaction_date`, the same expense-like `transaction_type` set, program
 * grouping by `program_area` (untagged rows fall to the overhead bucket), and the
 * same rounding. The grouping key is `program_area` (the column the dashboard groups
 * by), NOT `program_id`.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { FinanceTxnRow } from './financeHealth.port.ts';

/** The default rolling window, matching the dashboard `programCostSnapshot` default. */
export const FINANCE_WINDOW_DAYS = 90;

/** How many representative transaction rows the figure cites (bounded). */
const CITED_TXN_MAX = 12;

/** The em dash this copy must never contain (codepoint form; no raw glyph in source). */
const EM_DASH = String.fromCharCode(0x2014);

/** Bound on a single user-visible string. */
const FINANCE_TEXT_MAX = 600;

/**
 * The expense-like transaction types the aggregation counts, taken verbatim from the
 * dashboard `programCostSnapshot` (`EXPENSE_STYLE`), so the two agree row for row.
 */
const EXPENSE_STYLE: ReadonlySet<string> = new Set([
  'expense',
  'payroll',
  'reimbursement',
  'transfer_out',
  'bill',
  'refund_issued',
]);

/** The overhead / untagged bucket label the dashboard uses. */
export const UNALLOCATED_LABEL = 'Unallocated / overhead (not tagged to a program)';

// ─── Routing predicate ─────────────────────────────────────────────────────────

/**
 * Exact finance-health phrases, kept as a SUFFICIENT condition so nothing that routed
 * here before can stop (see the conjunction below for why that is not enough).
 */
const FINANCE_HEALTH_KEYWORDS: readonly string[] = [
  'how are our finances',
  'how are we doing financially',
  'how are we doing on finances',
  'financial health',
  'finance health',
  'finances snapshot',
  'financial snapshot',
  'spending snapshot',
  'spending overview',
  'spending breakdown',
  'where is our spending going',
  'where are we spending',
  'how much are we spending',
  'program spending',
  'cost breakdown',
  'finances overview',
  'months of runway',
  'cash runway',
  'financial runway',
];

/**
 * Phrases that belong to a MORE SPECIFIC finance skill or require the full aware
 * loop (`assist`) to compare programs, evaluate performance, advise on cutbacks, or
 * synthesize a compound burn + runway read (`current burn`). A grant-funding question
 * routes to `grant_spend`; a 990 / functional-split question routes to
 * `functional_expense`; a restricted-fund question routes to `grant_spend`.
 */
const FINANCE_HEALTH_STANDDOWN_RE =
  /\b(grant|990|functional expense|restricted fund|current burn|which program|what (?:current |active )?program|doing the best|cut back|scale back|compare|underperforming)\b/i;

/**
 * A finance SUBJECT: what the question is about. Deliberately excludes bare 'cost' /
 * 'costs' / 'expense', which belong to `functional_expense` and `expense_categorize`.
 */
const FINANCE_SUBJECTS: readonly string[] = [
  'finances',
  'financial',
  'financially',
  'spending',
  'budget',
  'cash flow',
  'cash position',
  'burn rate',
  'runway',
];

/** A health / status framing applied to that subject. */
const FINANCE_STATUS_CUES: readonly string[] = [
  'health',
  'healthy',
  'how are',
  'how much',
  'how many months',
  'read on',
  'snapshot',
  'overview',
  'breakdown',
  'doing',
  'shape',
  'position',
  'status',
  'look like',
  'going into',
];

/**
 * Runway routing boundary:
 *   - Direct single-metric runway questions ("How many months of runway do we have?",
 *     "cash runway") route here (`finance_health`).
 *   - Compound multi-metric questions pairing `current burn` with `runway`
 *     ("What is our current burn and how much runway do we have?", pinned in
 *     `operationalGoldenCases.ts` case `burn-runway`) stand down via
 *     `FINANCE_HEALTH_STANDDOWN_RE` so the aware loop (`assist`) synthesizes both
 *     metrics off the Finance surface.
 */

/**
 * The finance_health `match()` predicate: true when the message asks about the org's
 * overall finances / spending health, and false when it is a grant-funding, 990, or
 * restricted-fund question (those route to the more specific finance skills).
 *
 * The exact-phrase list alone could not express the question: 'financial health' was
 * listed but 'are we financially healthy' was not, and 'how are our finances' was
 * listed but 'give me a read on our finances' was not. Both dead-ended at `assist`.
 *
 * Now: the original phrase, OR a finance subject carrying a health / status framing.
 * Strictly additive. The stand-down runs FIRST and is unchanged, so a grant / 990 /
 * restricted-fund question still reaches its own more specific skill even though this
 * one registers earlier. Pure.
 */
export function matchesFinanceHealthIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (FINANCE_HEALTH_STANDDOWN_RE.test(lower)) return false;
  if (FINANCE_HEALTH_KEYWORDS.some((kw) => lower.includes(kw))) return true;
  const hasSubject = FINANCE_SUBJECTS.some((kw) => lower.includes(kw));
  if (!hasSubject) return false;
  return FINANCE_STATUS_CUES.some((kw) => lower.includes(kw));
}

// ─── Result types (carry the cascade signals) ──────────────────────────────────

/** One program bucket in the spending breakdown. */
export interface FinanceProgramBucket {
  label: string;
  totalUsd: number;
  pctOfExpense: number;
}

/**
 * The finance snapshot. Mirrors the dashboard `ProgramCostSnapshot` shape plus the
 * citation handles and the confidence-cascade signals. Null-safe: an empty org
 * produces no snapshot (the skill abstains instead of emitting a fabricated zero).
 */
export interface FinanceSnapshot {
  windowDays: number;
  windowStartYmd: string;
  expenseTransactionCount: number;
  totalExpenseUsd: number;
  programDirectUsd: number;
  unallocatedUsd: number;
  unallocatedPctOfExpense: number;
  byProgramBucket: FinanceProgramBucket[];
  topExpenseCategories: { category: string; totalUsd: number }[];
  /** Representative transaction ids the figure cites (bounded). */
  citedTransactionIds: string[];
}

/**
 * The skill result, pre-draft, exposing the confidence-cascade validation signals
 * (design doc section 3, component 4) the future feature extractor reads WITHOUT a
 * rewire. This wave builds NO routing on them.
 */
export interface FinanceHealthResult {
  /** The snapshot when the org has expense data; null when it has none (abstain). */
  snapshot: FinanceSnapshot | null;
  /** Whether every considered row parsed into the expected shape. */
  schemaValid: boolean;
  /** Fraction of the stated figure traceable to a cited row (1.0 when all rows carry an id). */
  provenanceCoverage: number;
  /** How many expense rows the aggregation considered. */
  rowsConsidered: number;
}

// ─── Aggregation (pure; the server-side replica of programCostSnapshot) ─────────

/** Absolute value of an amount, defaulting to 0 for a non-finite input. */
function absAmount(value: number): number {
  return Number.isFinite(value) ? Math.abs(value) : 0;
}

/** Round to cents (two decimals). */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Round a percentage to one decimal place. */
function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** True when a row is expense-like (mirrors the dashboard `isExpenseLike`). */
function isExpenseLike(row: FinanceTxnRow): boolean {
  const t = (row.transactionType ?? '').toLowerCase();
  return EXPENSE_STYLE.has(t) || t === 'expense';
}

/** True when the row date is on/after the window start (YYYY-MM-DD compare). */
function onOrAfter(row: FinanceTxnRow, startYmd: string): boolean {
  const d = row.transactionDate;
  if (typeof d !== 'string' || d.trim().length === 0) return false;
  return d.slice(0, 10) >= startYmd;
}

/**
 * Compute the finance snapshot from ledger rows, replicating the dashboard
 * `computeProgramCostSnapshot` aggregation exactly. Returns null when there is no
 * expense data in the window (the skill then abstains, never emitting a zero as if
 * it were real). Pure; never throws.
 */
export function computeFinanceSnapshot(
  rows: readonly FinanceTxnRow[],
  windowStartYmd: string,
  windowDays: number = FINANCE_WINDOW_DAYS,
): FinanceSnapshot | null {
  let totalExpenseUsd = 0;
  let programDirectUsd = 0;
  let expenseTransactionCount = 0;
  const bucketMap = new Map<string, number>();
  const catMap = new Map<string, number>();
  const citedTransactionIds: string[] = [];

  for (const row of rows) {
    if (!isExpenseLike(row) || !onOrAfter(row, windowStartYmd)) continue;
    expenseTransactionCount += 1;
    const amt = absAmount(row.amount);
    totalExpenseUsd += amt;

    const area = (row.programArea ?? '').trim();
    if (area.length > 0) {
      programDirectUsd += amt;
      bucketMap.set(area, (bucketMap.get(area) ?? 0) + amt);
    } else {
      bucketMap.set(UNALLOCATED_LABEL, (bucketMap.get(UNALLOCATED_LABEL) ?? 0) + amt);
    }

    const cat =
      (row.category ?? '').trim().length > 0 ? (row.category as string).toLowerCase() : 'other';
    catMap.set(cat, (catMap.get(cat) ?? 0) + amt);

    if (citedTransactionIds.length < CITED_TXN_MAX) citedTransactionIds.push(row.id);
  }

  // No expense data in the window: honest empty state, not a fabricated zero.
  if (expenseTransactionCount === 0 || totalExpenseUsd <= 0) return null;

  const unallocatedUsd = Math.max(0, totalExpenseUsd - programDirectUsd);
  const byProgramBucket: FinanceProgramBucket[] = [...bucketMap.entries()]
    .map(([label, raw]) => ({
      label,
      totalUsd: round2(raw),
      pctOfExpense: round1((raw / totalExpenseUsd) * 100),
    }))
    .sort((a, b) => b.totalUsd - a.totalUsd)
    .slice(0, 12);
  const topExpenseCategories = [...catMap.entries()]
    .map(([category, raw]) => ({ category, totalUsd: round2(raw) }))
    .sort((a, b) => b.totalUsd - a.totalUsd)
    .slice(0, 8);

  return {
    windowDays,
    windowStartYmd,
    expenseTransactionCount,
    totalExpenseUsd: round2(totalExpenseUsd),
    programDirectUsd: round2(programDirectUsd),
    unallocatedUsd: round2(unallocatedUsd),
    unallocatedPctOfExpense: round1((unallocatedUsd / totalExpenseUsd) * 100),
    byProgramBucket,
    topExpenseCategories,
    citedTransactionIds,
  };
}

// ─── Render (bounded, em-dash-free, no "money" word, no domain) ─────────────────

/** Format a dollar figure as bounded human text. */
export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${Math.round(safe).toLocaleString('en-US')}`;
}

/** Strip any em dash and bound a user-visible string. Pure; never throws. */
export function boundFinanceText(value: string): string {
  const stripped = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  const trimmed = stripped.trim();
  return trimmed.length > FINANCE_TEXT_MAX ? trimmed.slice(0, FINANCE_TEXT_MAX) : trimmed;
}

/**
 * The honest empty-state copy: books are not connected, so do not invent a
 * figure. Names no domain, uses "finances / spending" (never "money"), and
 * never implies a zero is a real figure.
 */
export const FINANCE_HEALTH_EMPTY_TEXT =
  'Books are not connected. I will not invent a spend figure. Connect an account feed or add expenses, and I can break down where spending is going.';

/** The lookup-failed copy (a read error, not a data miss). */
export const FINANCE_HEALTH_FAILED_TEXT =
  'I could not pull your finances snapshot right now. Please try again in a moment.';

/**
 * Build the deterministic finances-health summary from the snapshot: total spend in
 * the window, the program vs overhead split, and the top program buckets. Never says
 * "money"; no em dash; names no domain.
 */
export function renderFinanceHealthText(snapshot: FinanceSnapshot): string {
  const sentences: string[] = [];
  sentences.push(
    `Over the last ${snapshot.windowDays} days you have spent ${formatUsd(snapshot.totalExpenseUsd)} across ${snapshot.expenseTransactionCount} transaction(s).`,
  );
  sentences.push(
    `${formatUsd(snapshot.programDirectUsd)} (${round1(100 - snapshot.unallocatedPctOfExpense)}%) is tagged to programs; ${formatUsd(snapshot.unallocatedUsd)} (${snapshot.unallocatedPctOfExpense}%) is overhead or untagged.`,
  );
  const topBuckets = snapshot.byProgramBucket
    .filter((b) => b.label !== UNALLOCATED_LABEL)
    .slice(0, 3);
  if (topBuckets.length > 0) {
    const parts = topBuckets.map(
      (b) => `${b.label} (${formatUsd(b.totalUsd)}, ${b.pctOfExpense}%)`,
    );
    sentences.push(`Your largest program spend: ${parts.join('; ')}.`);
  }
  return boundFinanceText(sentences.join(' '));
}
