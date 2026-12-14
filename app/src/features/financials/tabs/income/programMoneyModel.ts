import type { FinancialCompositionRollup } from '../../utils/aggregateFinancialComposition';
import type { ProgramCostTx } from '@lib/programCostSnapshot';

/**
 * Pure rollup behind the "By program" panel: joins donation money-in (the
 * composition rollup's byProgram rows, keyed by program id with resolved
 * labels) with expense-like synced transactions (tagged by program_area label)
 * into one row per program. Spend rows that match no donation program keep
 * their own row; untagged spend and unattributed donations fold into a single
 * "Unallocated" bucket the UI surfaces honestly.
 */

export type ProgramMoneyRow = {
  key: string;
  label: string;
  moneyInUsd: number;
  spendUsd: number;
};

const EXPENSE_STYLE = new Set([
  'expense',
  'payroll',
  'reimbursement',
  'transfer_out',
  'bill',
  'refund_issued',
]);

const absAmt = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.abs(n) : 0;
};

const normLabel = (s: string): string => s.trim().toLowerCase();

export function fmtUsdCompact(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${Math.round(n).toLocaleString()}`;
}

export function buildProgramMoneyRows(
  rollup: FinancialCompositionRollup | undefined,
  transactions: readonly ProgramCostTx[] | undefined,
  maxRows = 8,
): { rows: ProgramMoneyRow[]; unallocated: ProgramMoneyRow; maxUsd: number } {
  const byLabel = new Map<string, ProgramMoneyRow>();
  const unallocated: ProgramMoneyRow = {
    key: '__unallocated',
    label: 'Unallocated',
    moneyInUsd: 0,
    spendUsd: 0,
  };

  for (const p of rollup?.byProgram ?? []) {
    const amount = absAmt(p.amount);
    if (amount <= 0) continue;
    const label = (p.label ?? '').trim() || 'Unlabeled program';
    const norm = normLabel(label);
    const existing = byLabel.get(norm);
    if (existing) existing.moneyInUsd += amount;
    else byLabel.set(norm, { key: p.key || norm, label, moneyInUsd: amount, spendUsd: 0 });
  }

  for (const tx of transactions ?? []) {
    const type = (tx.transaction_type ?? '').toLowerCase();
    if (!EXPENSE_STYLE.has(type)) continue;
    const amount = absAmt(tx.amount);
    if (amount <= 0) continue;
    const area = (tx.program_area ?? '').trim();
    if (!area) {
      unallocated.spendUsd += amount;
      continue;
    }
    const norm = normLabel(area);
    const existing = byLabel.get(norm);
    if (existing) existing.spendUsd += amount;
    else byLabel.set(norm, { key: norm, label: area, moneyInUsd: 0, spendUsd: amount });
  }

  const sorted = [...byLabel.values()].sort(
    (a, b) => b.moneyInUsd + b.spendUsd - (a.moneyInUsd + a.spendUsd),
  );
  const rows = sorted.slice(0, maxRows);
  // Overflow rows fold into Unallocated? No — they are attributed, just small.
  // Fold them into a labeled "Everything else" row instead so totals stay honest.
  const overflow = sorted.slice(maxRows);
  if (overflow.length > 0) {
    rows.push({
      key: '__other',
      label: `${overflow.length} more program${overflow.length === 1 ? '' : 's'}`,
      moneyInUsd: overflow.reduce((s, r) => s + r.moneyInUsd, 0),
      spendUsd: overflow.reduce((s, r) => s + r.spendUsd, 0),
    });
  }

  const maxUsd = Math.max(
    1,
    ...rows.map((r) => Math.max(r.moneyInUsd, r.spendUsd)),
    unallocated.moneyInUsd,
    unallocated.spendUsd,
  );

  return { rows, unallocated, maxUsd };
}
