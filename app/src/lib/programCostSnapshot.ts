import { orgLocalDate } from '@lib/orgLocalDate';

/**
 * Pure rollup: synced cash expenses to mission-tagged vs unallocated buckets.
 *
 * Lives in the shared lib since 2026-09-02 (D1.8b). It has one date import and two
 * owners (Finance's mission-cost panel and Programs' financials hook), and
 * while it sat inside the Finance feature the Programs body pulled the whole
 * 469 KB Finance chunk through the barrel to reach it, on every dashboard load
 * where Programs mounted.
 */

export type ProgramCostTx = {
  amount?: unknown;
  transaction_date?: string | null;
  transaction_type?: string | null;
  category?: string | null;
  program_area?: string | null;
};

const EXPENSE_STYLE = new Set([
  'expense',
  'payroll',
  'reimbursement',
  'transfer_out',
  'bill',
  'refund_issued',
]);

function isExpenseLike(row: ProgramCostTx): boolean {
  const t = (row.transaction_type ?? '').toLowerCase();
  if (EXPENSE_STYLE.has(t)) return true;
  return t === 'expense';
}

function absAmt(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n);
}

/** YYYY-MM-DD comparison only (txn dates stored as ISO date strings). */
function onOrAfterDate(row: ProgramCostTx, startYmd: string): boolean {
  const d = row.transaction_date;
  if (typeof d !== 'string' || !d.trim()) return false;
  const slice = d.slice(0, 10);
  return slice >= startYmd;
}

export type ProgramBucketRow = {
  label: string;
  totalUsd: number;
  pctOfExpense: number;
};

export type ProgramCostSnapshot = {
  windowDays: number;
  windowStartYmd: string;
  expenseTransactionCount: number;
  totalExpenseUsd: number;
  programDirectUsd: number;
  unallocatedUsd: number;
  unallocatedPctOfExpense: number;
  byProgramBucket: ProgramBucketRow[];
  topExpenseCategories: { category: string; totalUsd: number }[];
};

/** Rolling window snapshot from in-memory ledger rows (Plaid/QB/Stipe-normalized txns). */
export function computeProgramCostSnapshot(
  transactions: readonly ProgramCostTx[],
  windowDays = 90,
  now = new Date(),
): ProgramCostSnapshot | null {
  const days = Math.min(366, Math.max(7, Math.floor(windowDays)));
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  const windowStartYmd = orgLocalDate(start);

  let totalExpenseUsd = 0;
  let programDirectUsd = 0;
  const bucketMap = new Map<string, number>();
  const catMap = new Map<string, number>();
  let expenseTransactionCount = 0;

  for (const row of transactions) {
    if (!row || typeof row !== 'object') continue;
    if (!isExpenseLike(row)) continue;
    if (!onOrAfterDate(row, windowStartYmd)) continue;

    expenseTransactionCount += 1;
    const amt = absAmt(row.amount);
    totalExpenseUsd += amt;

    const rawArea = typeof row.program_area === 'string' ? row.program_area.trim() : '';
    if (rawArea) {
      programDirectUsd += amt;
      bucketMap.set(rawArea, (bucketMap.get(rawArea) ?? 0) + amt);
    } else {
      const unallocated = 'Unallocated / overhead (not tagged to a program)';
      bucketMap.set(unallocated, (bucketMap.get(unallocated) ?? 0) + amt);
    }

    const catRaw = typeof row.category === 'string' && row.category.trim() ? row.category : 'Other';
    const cat = catRaw.toLowerCase();
    catMap.set(cat, (catMap.get(cat) ?? 0) + amt);
  }

  const unallocatedUsd = Math.max(0, totalExpenseUsd - programDirectUsd);

  const byProgramBucket: ProgramBucketRow[] = [...bucketMap.entries()]
    .map(([label, totalUsdRaw]) => {
      const totalUsd = Math.round(totalUsdRaw * 100) / 100;
      const pct = totalExpenseUsd > 0 ? Math.round((totalUsdRaw / totalExpenseUsd) * 1000) / 10 : 0;
      return { label, totalUsd, pctOfExpense: pct };
    })
    .sort((a, b) => b.totalUsd - a.totalUsd)
    .slice(0, 12);

  const topExpenseCategories = [...catMap.entries()]
    .map(([category, totalUsdRaw]) => ({
      category,
      totalUsd: Math.round(totalUsdRaw * 100) / 100,
    }))
    .sort((a, b) => b.totalUsd - a.totalUsd)
    .slice(0, 8);

  const unallocatedPctOfExpense =
    totalExpenseUsd > 0 ? Math.round((unallocatedUsd / totalExpenseUsd) * 1000) / 10 : 0;

  if (totalExpenseUsd <= 0 && expenseTransactionCount === 0) {
    return {
      windowDays: days,
      windowStartYmd,
      expenseTransactionCount: 0,
      totalExpenseUsd: 0,
      programDirectUsd: 0,
      unallocatedUsd: 0,
      unallocatedPctOfExpense: 0,
      byProgramBucket: [],
      topExpenseCategories: [],
    };
  }

  totalExpenseUsd = Math.round(totalExpenseUsd * 100) / 100;
  programDirectUsd = Math.round(programDirectUsd * 100) / 100;

  return {
    windowDays: days,
    windowStartYmd,
    expenseTransactionCount,
    totalExpenseUsd,
    programDirectUsd,
    unallocatedUsd: Math.round(unallocatedUsd * 100) / 100,
    unallocatedPctOfExpense,
    byProgramBucket,
    topExpenseCategories,
  };
}
