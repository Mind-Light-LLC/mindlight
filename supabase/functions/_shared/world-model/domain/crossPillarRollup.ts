/**
 * CrossPillarRollup — org-wide aggregates derived from a WorldModelSnapshot.
 *
 * Distinct from the live `_shared/crossPillarSnapshot.ts` (a DB join-shaped
 * summary phil-v2 consumes today). This is a PURE builder over snapshot arrays:
 * no DB client, no network. Converging the two is future work.
 *
 * Honesty rule (AC3): never invent dollar figures. When finance is not loaded
 * or empty, sums are 0 and coverage flags say so; `remaining` stays null when
 * a budget is unknown.
 *
 * AMOUNT SIGN CONVENTION (verified): `amount` is a positive magnitude; the sign
 * is `transactionType`. Income adds to revenue, expense adds to burn, transfer
 * is net-zero (excluded from both).
 */

import type { EntityId, MonetaryAmount } from './types.ts';
import type { WorldModelSnapshot } from './snapshot.ts';
import { isEntityLoaded } from './snapshot.ts';
import type { FinancialTransaction, FinancialTransactionSource } from './financialTransaction.ts';
import type { Program } from './program.ts';

/** Income magnitude keyed by connector source. */
export type RevenueBySource = Record<FinancialTransactionSource, MonetaryAmount>;

/** Count of workspace grants keyed by status string. */
export type GrantsByStatus = Record<string, number>;

/** Per-program spend vs budget. `remaining` is null when budget is unknown. */
export type ProgramBurn = {
  programId: EntityId;
  budget: MonetaryAmount | null;
  /** Sum of expense transactions attributable to the program. */
  spend: MonetaryAmount;
  remaining: MonetaryAmount | null;
};

/**
 * Org-wide rollup. Coverage flags let consumers tell "zero" apart from
 * "no finance / budget data loaded".
 */
export type CrossPillarRollup = {
  revenueBySource: RevenueBySource;
  totalRevenue: MonetaryAmount;
  grantsByStatus: GrantsByStatus;
  programBurn: ProgramBurn[];
  /** Bucket for expense rows whose program_area matched no program. */
  uncategorizedBurn: MonetaryAmount;
  hasFinancialData: boolean;
  hasBudgetData: boolean;
};

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

function magnitude(value: MonetaryAmount | null | undefined): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n);
}

/** Normalize free text for fuzzy program matching (lowercase, collapse space). */
function normalizeText(value: string | null | undefined): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Resolve a transaction's free-text `program_area` to a program id by matching
 * against `Program.name` or `Program.focusArea`. Returns null when no match;
 * the caller routes unmatched spend to the uncategorized bucket. Never invents
 * a program.
 */
function matchProgramId(programArea: string | null, programs: readonly Program[]): EntityId | null {
  const needle = normalizeText(programArea);
  if (!needle) return null;
  for (const p of programs) {
    if (normalizeText(p.name) === needle) return p.id;
    if (normalizeText(p.focusArea) === needle) return p.id;
  }
  return null;
}

/** Pure expense rollup keyed by resolved program id, plus an uncategorized total. */
function aggregateBurn(
  transactions: readonly FinancialTransaction[],
  programs: readonly Program[],
): { spendByProgram: Map<EntityId, number>; uncategorized: number } {
  const spendByProgram = new Map<EntityId, number>();
  let uncategorized = 0;

  for (const tx of transactions) {
    if ((tx.transactionType ?? '').toLowerCase() !== 'expense') continue;
    const amt = magnitude(tx.amount);
    const pid = matchProgramId(tx.programArea, programs);
    if (pid) {
      spendByProgram.set(pid, (spendByProgram.get(pid) ?? 0) + amt);
    } else {
      uncategorized += amt;
    }
  }

  return { spendByProgram, uncategorized };
}

/**
 * Build the org-wide cross-pillar rollup from a snapshot. Pure: reads only
 * snapshot arrays and the `loaded` set. When `financial_transactions` is not
 * loaded, revenue and burn are zero and `hasFinancialData` is false. Program
 * burn `remaining` is null when the program budget is unknown.
 */
export function buildCrossPillarRollup(snapshot: WorldModelSnapshot): CrossPillarRollup {
  const financialsLoaded = isEntityLoaded(snapshot, 'financial_transactions');
  const transactions = financialsLoaded ? snapshot.financialTransactions : [];
  const grantsLoaded = isEntityLoaded(snapshot, 'grants');

  // Revenue by source (income rows only; transfers and expenses excluded).
  const revenueBySource: RevenueBySource = {};
  let totalRevenue = 0;
  for (const tx of transactions) {
    const type = (tx.transactionType ?? '').toLowerCase();
    if (type === 'expense' || type === 'transfer') continue;
    const amt = magnitude(tx.amount);
    totalRevenue += amt;
    const source = tx.source || 'manual';
    revenueBySource[source] = (revenueBySource[source] ?? 0) + amt;
  }
  for (const key of Object.keys(revenueBySource)) {
    revenueBySource[key] = roundCents(revenueBySource[key]);
  }

  // Grants by status. Empty map when grants not loaded (not a fabricated zero map).
  const grantsByStatus: GrantsByStatus = {};
  if (grantsLoaded) {
    for (const g of snapshot.grants) {
      const status = (g.status ?? 'unknown') || 'unknown';
      grantsByStatus[status] = (grantsByStatus[status] ?? 0) + 1;
    }
  }

  // Program burn: expense spend matched to a program; budget from the program row.
  const { spendByProgram, uncategorized } = aggregateBurn(transactions, snapshot.programs);
  const programBurn: ProgramBurn[] = snapshot.programs.map((p) => {
    const spend = roundCents(spendByProgram.get(p.id) ?? 0);
    const budget = typeof p.budget === 'number' && Number.isFinite(p.budget) ? p.budget : null;
    const remaining = budget === null ? null : roundCents(budget - spend);
    return { programId: p.id, budget, spend, remaining };
  });

  const hasBudgetData = programBurn.some((b) => b.budget !== null);

  return {
    revenueBySource,
    totalRevenue: roundCents(totalRevenue),
    grantsByStatus,
    programBurn,
    uncategorizedBurn: roundCents(uncategorized),
    hasFinancialData: financialsLoaded && transactions.length > 0,
    hasBudgetData,
  };
}
