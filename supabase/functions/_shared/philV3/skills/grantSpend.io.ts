/**
 * Phil grant_spend skill typed io + pure helpers (Edge / Deno runtime).
 *
 * Pure type + helper module per the `<skill>.io.ts` pattern: no runtime I/O, no
 * provider, no DB, no `any`. It owns:
 *   - `matchesGrantSpendIntent` (the routing predicate; stands down for grant
 *     DISCOVERY so it does not fight `grant_search`),
 *   - the `GrantSpendResult` result type (carrying the confidence-cascade signals
 *     `schemaValid` / `provenanceCoverage` / `rowsConsidered`),
 *   - `rollUpAllocations`, the cite-or-strip rollup: every emitted figure anchors to
 *     a `grant_allocations` row (`grant_allocation` citation); an allocation that
 *     cannot be traced is STRIPPED, and all-untraceable yields no rollup (abstain),
 *   - the bounded, em-dash-free, money-word-free render helper.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import { isCommittedAllocation, type AllocationSpendRow } from './grantSpend.port.ts';

/** The em dash this copy must never contain (codepoint form; no raw glyph in source). */
const EM_DASH = String.fromCharCode(0x2014);

/** Bound on a single user-visible string. */
const GRANT_SPEND_TEXT_MAX = 600;

/** How many allocation lines the summary renders (bounded). */
const LINE_MAX = 6;

// ─── Routing predicate ─────────────────────────────────────────────────────────

/**
 * The original exact phrases, kept as a SUFFICIENT condition. Some of these carry no
 * consumption verb at all ('where is our grant funding going' is a destination
 * question), so the conjunction below cannot subsume them. Keeping them means the
 * widening is strictly additive: no phrasing that routed here before can stop.
 */
const GRANT_SPEND_PHRASES: readonly string[] = [
  'where is our grant funding going',
  'where our grant funding',
  'grant funding going',
  'grant spend',
  'grant spending',
  'grant allocations',
  'grant allocation',
  'restricted fund spend',
  'restricted funds spend',
  'restricted fund spending',
  'restricted funds spending',
  'how are we spending our grant',
  'spending our grant funding',
  'how is our grant funding',
];

/**
 * Consumption signals: the message is asking how much of an award has been used or
 * is left. Matched as substrings, so 'spend' also covers 'spending' and 'unspent'
 * only via its own entry (kept explicit for readability).
 */
const GRANT_SPEND_SIGNALS: readonly string[] = [
  'spend',
  'spent',
  'spending',
  'unspent',
  'drawn down',
  'draw down',
  'drawdown',
  'burn rate',
  'burned through',
  'allocation',
  'allocations',
  'utilized',
  'utilised',
  'is left',
  'left on',
  'remaining on',
  'how much is left',
];

/**
 * Award nouns: the thing being consumed must be an existing grant / award /
 * restricted fund, not the org's general budget (that is `finance_health`, which is
 * registered BEFORE this skill and keeps its turns regardless).
 */
const GRANT_SPEND_AWARD_NOUNS: readonly string[] = [
  'grant',
  'grants',
  'award',
  'awards',
  'restricted fund',
  'restricted funds',
  'grant funding',
];

/**
 * Grant DISCOVERY cues. When present the predicate stands down so a genuine
 * "find grants for us" routes to `grant_search`, never here.
 */
const GRANT_SPEND_STANDDOWN_RE =
  /\b(find|search for|apply|applying|opportunit|should we apply|new grants?|look for)\b/i;

/**
 * The grant_spend `match()` predicate: true when the message asks how much of an
 * EXISTING award has been used or is left, and false for grant discovery.
 *
 * This was ONLY a list of exact multi-word phrases, which required the consumption
 * verb and the award noun to be ADJACENT ('grant spending'). Real questions separate
 * them ("how much of the Simmons grant have we spent"), so every natural phrasing
 * missed and fell through to `assist`.
 *
 * It now accepts either the original phrase (some of which carry no consumption verb
 * and so must stay) OR a conjunction of one consumption signal AND one award noun,
 * which is phrasing-order independent. Strictly additive: nothing that matched before
 * stops matching. The discovery stand-down is unchanged, so `grant_search` keeps every
 * discovery turn. Pure.
 */
export function matchesGrantSpendIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (GRANT_SPEND_STANDDOWN_RE.test(lower)) return false;
  if (GRANT_SPEND_PHRASES.some((kw) => lower.includes(kw))) return true;
  const hasSignal = GRANT_SPEND_SIGNALS.some((kw) => lower.includes(kw));
  if (!hasSignal) return false;
  return GRANT_SPEND_AWARD_NOUNS.some((noun) => lower.includes(noun));
}

// ─── Result types (carry the cascade signals) ──────────────────────────────────

/** One rendered allocation line, every figure anchored to its `grant_allocation` citation. */
export interface AllocationLine {
  allocationId: string;
  label: string;
  allocatedAmount: number;
  spentAmount: number;
  remainingAmount: number;
  /** Parent grant award amount when recorded on nonprofit_grants.amount_requested. */
  grantAwardAmount?: number | null;
  /** True when the spend figure is traced to >= 1 transaction (else spend is omitted as untraced). */
  spendTraced: boolean;
}

/** The cite-or-strip rollup: only traceable allocation lines, plus the traceable total. */
export interface GrantSpendRollup {
  lines: AllocationLine[];
  totalAllocated: number;
  totalSpent: number;
  /** Citations for every emitted figure (one `grant_allocation` per line). */
  citations: PhilV3Citation[];
}

/**
 * The skill result, pre-draft, exposing the confidence-cascade validation signals.
 * This wave builds NO routing on them.
 */
export interface GrantSpendResult {
  rollup: GrantSpendRollup | null;
  schemaValid: boolean;
  /** Fraction of allocation rows whose spend figure was traceable to a transaction. */
  provenanceCoverage: number;
  rowsConsidered: number;
}

// ─── Cite-or-strip rollup (pure) ────────────────────────────────────────────────

/** Round to cents. */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Build the human label for an allocation line. */
function allocationLabel(row: AllocationSpendRow): string {
  const funder = (row.funderName ?? '').trim();
  const title = (row.grantTitle ?? '').trim();
  if (funder && title) return `${funder}: ${title}`;
  if (title) return title;
  if (funder) return funder;
  return 'Grant allocation';
}

/**
 * Roll up the allocation rows with cite-or-strip. Every emitted figure anchors to a
 * `grant_allocations` row: an allocation row with no id is STRIPPED (it cannot be
 * cited), the spend figure is emitted only when traced (else omitted), and when NO
 * allocation row survives the rollup is null so the skill abstains rather than emit
 * an untraced total. Pure; never throws.
 */
export function rollUpAllocations(rows: readonly AllocationSpendRow[]): GrantSpendRollup | null {
  const lines: AllocationLine[] = [];
  const citations: PhilV3Citation[] = [];
  let totalAllocated = 0;
  let totalSpent = 0;

  for (const row of rows) {
    // Strip any figure that cannot trace to a grant_allocations row (no id => no cite).
    if (typeof row.allocationId !== 'string' || row.allocationId.trim().length === 0) continue;
    // Strip anything not yet committed. A proposed allocation is somebody's intent,
    // and reporting intent as funding is the failure cite-or-strip exists to prevent.
    // The real port already filters in SQL; this is the second, port-independent guard.
    if (!isCommittedAllocation(row.status)) continue;
    const allocated = round2(row.allocatedAmount);
    // The spend figure is only emitted when it is traced to real transactions; an
    // untraced spend is stripped (reported as 0 spend-traced == false).
    const spent = row.hasTracedSpend ? round2(row.spentAmount) : 0;
    const grantAwardAmount =
      typeof row.grantAwardAmount === 'number' &&
      Number.isFinite(row.grantAwardAmount) &&
      row.grantAwardAmount > 0
        ? round2(row.grantAwardAmount)
        : null;
    lines.push({
      allocationId: row.allocationId,
      label: allocationLabel(row),
      allocatedAmount: allocated,
      spentAmount: spent,
      remainingAmount: round2(allocated - spent),
      ...(grantAwardAmount !== null ? { grantAwardAmount } : {}),
      spendTraced: row.hasTracedSpend,
    });
    citations.push({
      kind: 'grant_allocation',
      allocationId: row.allocationId,
      field: 'allocated_amount',
    });
    totalAllocated += allocated;
    totalSpent += spent;
  }

  if (lines.length === 0) return null;
  return {
    lines,
    totalAllocated: round2(totalAllocated),
    totalSpent: round2(totalSpent),
    citations,
  };
}

// ─── Render (bounded, em-dash-free, no "money" word, no domain) ─────────────────

/** Format a dollar figure as bounded human text. */
export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${Math.round(safe).toLocaleString('en-US')}`;
}

/** Strip any em dash and bound a user-visible string. Pure; never throws. */
export function boundGrantSpendText(value: string): string {
  const stripped = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  const trimmed = stripped.trim();
  return trimmed.length > GRANT_SPEND_TEXT_MAX ? trimmed.slice(0, GRANT_SPEND_TEXT_MAX) : trimmed;
}

/** The honest empty-state copy: no allocations on record. Names no domain, no "money". */
export const GRANT_SPEND_EMPTY_TEXT =
  'I do not see any grant fund allocations on record for this workspace yet. Once your grants are allocated to programs, I can show where the restricted funding is going.';

/** The lookup-failed copy (a read error, not a data miss). */
export const GRANT_SPEND_FAILED_TEXT =
  'I could not pull your grant spending right now. Please try again in a moment.';

/**
 * Build the deterministic grant-spend summary: the total committed vs spent, then a
 * per-allocation breakdown. Every figure shown is one the rollup traced to an
 * allocation row. Never says "money"; no em dash; names no domain.
 */
export function renderGrantSpendText(rollup: GrantSpendRollup): string {
  const sentences: string[] = [];
  sentences.push(
    `Across ${rollup.lines.length} grant allocation(s) you have committed ${formatUsd(rollup.totalAllocated)} and spent ${formatUsd(rollup.totalSpent)} to date.`,
  );
  const lines = rollup.lines.slice(0, LINE_MAX).map((line) => {
    const spendClause = line.spendTraced
      ? `${formatUsd(line.spentAmount)} spent, ${formatUsd(line.remainingAmount)} remaining`
      : 'no spending traced yet';
    const awardClause =
      typeof line.grantAwardAmount === 'number' && line.grantAwardAmount >= line.allocatedAmount
        ? ` (of ${formatUsd(line.grantAwardAmount)} award, ${formatUsd(round2(line.grantAwardAmount - line.allocatedAmount))} unallocated)`
        : '';
    return `${line.label}: ${formatUsd(line.allocatedAmount)} allocated${awardClause}, ${spendClause}`;
  });
  if (lines.length > 0) sentences.push(`Breakdown: ${lines.join('; ')}.`);
  return boundGrantSpendText(sentences.join(' '));
}
