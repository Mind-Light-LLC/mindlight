/**
 * Phil functional_expense skill typed io + pure helpers (Edge / Deno runtime).
 *
 * Pure type + helper module per the `<skill>.io.ts` pattern: no runtime I/O, no
 * provider, no DB, no `any`. It owns:
 *   - the closed `FUNCTION_TYPES` allow-list (`program | management | fundraising`),
 *     the single source of truth this skill and `expense_categorize` share,
 *   - `matchesFunctionalExpenseIntent` (the 990 / functional-split predicate),
 *   - the `FunctionalSplit` / `FunctionalExpenseResult` types (carrying the
 *     confidence-cascade signals),
 *   - `computeFunctionalSplit`, which splits program / management / fundraising from
 *     TAGGED rows only and reports tagged coverage as a first-class number (it NEVER
 *     applies the src 75/15/10 heuristic), and
 *   - the bounded, em-dash-free, money-word-free render helpers.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import { foldedIncludesAny } from './keywordFold.ts';
import { EXPENSE_TYPES, type FunctionalTxnRow } from './functionalExpense.port.ts';

/** The closed set of 990 functional classes. The single source of truth for both skills. */
export const FUNCTION_TYPES = ['program', 'management', 'fundraising'] as const;
export type FunctionType = (typeof FUNCTION_TYPES)[number];

/** True when a value is one of the three allowed functional classes. Pure. */
export function isFunctionType(value: unknown): value is FunctionType {
  return typeof value === 'string' && (FUNCTION_TYPES as readonly string[]).includes(value);
}

/**
 * The minimum tagged coverage (fraction of expense dollars carrying a `function_type`)
 * below which the skill reports the honest low-coverage state instead of a split. We
 * never extrapolate a full split from partial tags, so a low-coverage split would
 * mislead. DEVIATION NOTE: the spec left the exact threshold open; 0.5 is chosen so a
 * split is only reported when at least half the expense dollars are tagged.
 */
export const COVERAGE_THRESHOLD = 0.5;

/** The em dash this copy must never contain (codepoint form; no raw glyph in source). */
const EM_DASH = String.fromCharCode(0x2014);

/** Bound on a single user-visible string. */
const FUNCTIONAL_TEXT_MAX = 600;

/** How many representative transaction rows the figure cites (bounded). */
const CITED_TXN_MAX = 12;

/**
 * Expense-like transaction types the split counts. Derived from the single source of
 * truth (`EXPENSE_TYPES` in `functionalExpense.port.ts`) shared with the DB port's SQL
 * `.in()` filter, so the in-memory filter and the SQL filter agree row for row.
 */
const EXPENSE_STYLE: ReadonlySet<string> = new Set(EXPENSE_TYPES);

// ─── Routing predicate ─────────────────────────────────────────────────────────

/** 990 / functional-split phrases the routing predicate recognizes. */
const FUNCTIONAL_KEYWORDS: readonly string[] = [
  'are we ready for the 990',
  'ready for our 990',
  'ready for the 990',
  'form 990',
  'the 990',
  'our 990',
  'functional expense',
  'functional expenses',
  'functional split',
  'expense split',
  'program vs admin',
  'program versus admin',
  'program and admin',
  'admin and fundraising',
  'program admin fundraising',
  'overhead ratio',
  'program expense ratio',
];

/**
 * Share-of-spend phrasings: the same 990 question asked as a proportion rather than
 * with the word "functional". These carry a program / admin / fundraising subject on
 * their own, so they need no other cue.
 */
const FUNCTIONAL_SHARE_KEYWORDS: readonly string[] = [
  'percent of spending',
  'percentage of spending',
  'percent of our spending',
  'what percent went to programs',
  'percent to programs',
  'went to programs',
  'spent on programs',
  'share of spending',
  'split our costs',
  'split our expenses',
  'split our spending',
];

/**
 * Filing-deadline cues. A question asking when the Form 990 is due ("When is our
 * next Form 990 due?") is a compliance-posture question (`get_compliance_posture`
 * in `assist`), not a Part IX functional-expense split question, unless it also
 * names the functional split or expense breakdown.
 */
const FILING_DUE_DATE_RE =
  /\b(?:when\s+is|what\s+date|due\s+date|deadline|file\s+by|filing\s+date|due)\b/i;
const EXPLICIT_FUNCTIONAL_CUE_RE =
  /\b(?:functional|part\s+ix|split|breakdown|program\s+(?:vs|versus|and)|admin|fundraising|overhead|spending|expenses?|costs?)\b/i;
const COMPARATIVE_PROGRAM_ADVISORY_RE =
  /\b(?:(?:which|what)\s+(?:current\s+)?programs?|doing\s+(?:the\s+)?(?:best|worst)|cut\s+back|scale\s+back|sunset|expand|prioritize|underperforming|compare\s+(?:our\s+)?programs)\b/i;

/**
 * The functional_expense `match()` predicate: true when the message asks about the
 * 990 functional split (program / admin / fundraising) or the org's readiness for it.
 *
 * Comparison folds separators on both sides, because a list comma decided a route:
 * "split our costs into program, admin, and fundraising" does not contain the phrase
 * "admin and fundraising", so a textbook functional-split request missed by one comma
 * and fell through to `assist`. It also accepts the share-of-spend phrasings, which ask
 * the same question without the word "functional". Pure.
 */
export function matchesFunctionalExpenseIntent(text: string): boolean {
  if (FILING_DUE_DATE_RE.test(text) && !EXPLICIT_FUNCTIONAL_CUE_RE.test(text)) {
    return false;
  }
  if (COMPARATIVE_PROGRAM_ADVISORY_RE.test(text)) {
    return false;
  }
  return (
    foldedIncludesAny(text, FUNCTIONAL_KEYWORDS) ||
    foldedIncludesAny(text, FUNCTIONAL_SHARE_KEYWORDS)
  );
}

// ─── Result types (carry the cascade signals) ──────────────────────────────────

/** The program / management / fundraising split, computed from tagged rows only. */
export interface FunctionalSplit {
  programUsd: number;
  managementUsd: number;
  fundraisingUsd: number;
  taggedTotalUsd: number;
  untaggedTotalUsd: number;
  grandTotalUsd: number;
  programPct: number;
  managementPct: number;
  fundraisingPct: number;
  /** Fraction of expense dollars carrying a function_type tag. */
  coverage: number;
  /** True when coverage is below `COVERAGE_THRESHOLD` (report the honest low-coverage state). */
  belowThreshold: boolean;
  /** Representative TAGGED transaction ids the split cites (bounded). */
  citedTransactionIds: string[];
}

/**
 * The skill result, pre-draft, exposing the confidence-cascade validation signals.
 * This wave builds NO routing on them.
 */
export interface FunctionalExpenseResult {
  split: FunctionalSplit | null;
  schemaValid: boolean;
  /** Tagged coverage doubles as the provenance coverage of the split figures. */
  provenanceCoverage: number;
  rowsConsidered: number;
}

// ─── Split math (pure; TAGGED rows only, never the 75/15/10 heuristic) ──────────

function absAmount(value: number): number {
  return Number.isFinite(value) ? Math.abs(value) : 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function isExpenseLike(row: FunctionalTxnRow): boolean {
  const t = (row.transactionType ?? '').toLowerCase();
  return EXPENSE_STYLE.has(t) || t === 'expense';
}

/**
 * Compute the functional split from the expense rows. Program / management /
 * fundraising totals come from TAGGED rows only; untagged dollars are reported as
 * their own bucket and drive the coverage number. Returns null when there is no
 * expense data at all (the skill abstains, never a fabricated zero). When coverage is
 * below the threshold, `belowThreshold` is set so the skill reports the honest
 * low-coverage state instead of a misleading split. Pure; never throws.
 */
export function computeFunctionalSplit(rows: readonly FunctionalTxnRow[]): FunctionalSplit | null {
  let programUsd = 0;
  let managementUsd = 0;
  let fundraisingUsd = 0;
  let untaggedTotalUsd = 0;
  const citedTransactionIds: string[] = [];

  for (const row of rows) {
    if (!isExpenseLike(row)) continue;
    const amt = absAmount(row.amount);
    if (amt <= 0) continue;
    const fType = (row.functionType ?? '').toLowerCase();
    if (fType === 'program') programUsd += amt;
    else if (fType === 'management') managementUsd += amt;
    else if (fType === 'fundraising') fundraisingUsd += amt;
    else {
      untaggedTotalUsd += amt;
      continue;
    }
    if (citedTransactionIds.length < CITED_TXN_MAX) citedTransactionIds.push(row.id);
  }

  const taggedTotalUsd = programUsd + managementUsd + fundraisingUsd;
  const grandTotalUsd = taggedTotalUsd + untaggedTotalUsd;
  if (grandTotalUsd <= 0) return null;

  const coverage = taggedTotalUsd / grandTotalUsd;
  const pct = (part: number): number =>
    taggedTotalUsd > 0 ? round1((part / taggedTotalUsd) * 100) : 0;

  return {
    programUsd: round2(programUsd),
    managementUsd: round2(managementUsd),
    fundraisingUsd: round2(fundraisingUsd),
    taggedTotalUsd: round2(taggedTotalUsd),
    untaggedTotalUsd: round2(untaggedTotalUsd),
    grandTotalUsd: round2(grandTotalUsd),
    programPct: pct(programUsd),
    managementPct: pct(managementUsd),
    fundraisingPct: pct(fundraisingUsd),
    coverage: round2(coverage),
    belowThreshold: coverage < COVERAGE_THRESHOLD,
    citedTransactionIds,
  };
}

// ─── Render (bounded, em-dash-free, no "money" word, no domain) ─────────────────

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${Math.round(safe).toLocaleString('en-US')}`;
}

export function boundFunctionalText(value: string): string {
  const stripped = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  const trimmed = stripped.trim();
  return trimmed.length > FUNCTIONAL_TEXT_MAX ? trimmed.slice(0, FUNCTIONAL_TEXT_MAX) : trimmed;
}

/** The honest empty-state copy: no expenses to classify. No domain, no "money". */
export const FUNCTIONAL_EMPTY_TEXT =
  'I do not see any expenses on record to classify for the 990 yet. Once you have spending in the workspace, I can break it into program, management, and fundraising.';

/** The lookup-failed copy (a read error, not a data miss). */
export const FUNCTIONAL_FAILED_TEXT =
  'I could not pull your functional expense split right now. Please try again in a moment.';

/** The honest low-coverage copy: too few expenses are tagged to report a reliable split. */
export function renderLowCoverageText(split: FunctionalSplit): string {
  const pct = round1(split.coverage * 100);
  return boundFunctionalText(
    `Only ${pct}% of your expense spending is tagged with a functional class, so I cannot give you a reliable program / management / fundraising split yet. Tag more transactions and I will report the real split, never an estimated one.`,
  );
}

/** Build the deterministic functional-split summary from tagged rows. No "money"; no em dash. */
export function renderFunctionalSplitText(split: FunctionalSplit): string {
  const sentences: string[] = [];
  sentences.push(
    `Of the ${formatUsd(split.taggedTotalUsd)} in tagged expense spending, ${split.programPct}% is program (${formatUsd(split.programUsd)}), ${split.managementPct}% is management (${formatUsd(split.managementUsd)}), and ${split.fundraisingPct}% is fundraising (${formatUsd(split.fundraisingUsd)}).`,
  );
  sentences.push(
    `${round1(split.coverage * 100)}% of your expense spending is tagged; ${formatUsd(split.untaggedTotalUsd)} is still untagged.`,
  );
  return boundFunctionalText(sentences.join(' '));
}
