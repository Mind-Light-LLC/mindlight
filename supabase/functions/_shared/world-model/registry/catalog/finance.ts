/**
 * Handlers for list_recent_transactions, get_burn_summary and get_program_cost_snapshot, moved
 * out of ../catalog.ts unchanged so that file stays an assembler. The three share the income and
 * expense classification declared below. The capability entries and their routing descriptions
 * remain in ../catalog.ts.
 */

import type { CapabilityHandler } from '../types.ts';
import { clampLimit, fmtDate, toNumber } from '../helpers.ts';

const EXPENSE_TYPES = new Set([
  'expense',
  'payroll',
  'reimbursement',
  'transfer_out',
  'bill',
  'refund_issued',
]);

const INCOME_TYPES = new Set([
  'income',
  'donation',
  'grant_received',
  'deposit',
  'transfer_in',
  'refund_received',
]);

const FREQUENCY_TO_MONTHLY_FACTOR: Record<string, number> = {
  weekly: 4.345,
  biweekly: 2.1725,
  monthly: 1,
  quarterly: 1 / 3,
  semiannual: 1 / 6,
  annual: 1 / 12,
  yearly: 1 / 12,
};

export const listRecentTransactionsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 10);
  const category =
    typeof args.category === 'string' && (args.category as string).trim()
      ? (args.category as string).trim()
      : null;
  const direction =
    typeof args.direction === 'string' && (args.direction as string).trim()
      ? (args.direction as string).trim().toLowerCase()
      : null;

  let query = ctx.db
    .from('financial_transactions')
    .select(
      'id, transaction_date, amount, transaction_type, category, vendor_name, memo, description, fund_type, grant_id, campaign_id, program_area, source, status',
    )
    .eq('nonprofit_id', ctx.nonprofitId!)
    .order('transaction_date', { ascending: false, nullsFirst: false })
    .limit(Math.min(limit + 10, 40));

  if (category) {
    query = query.ilike('category', `%${category}%`);
  }

  const { data, error } = await query;
  if (error) {
    return { ok: false, error: error.message || 'Failed to load transactions' };
  }

  const rows = (Array.isArray(data) ? data : []).filter(
    (raw) =>
      String((raw as Record<string, unknown>)?.status ?? '').toLowerCase() !== 'voided_upstream',
  );
  const transactions = rows.slice(0, limit).map((row) => {
    const r = row as Record<string, unknown>;
    const tt = (r.transaction_type as string | null) ?? null;
    const classified = tt
      ? INCOME_TYPES.has(tt.toLowerCase())
        ? 'income'
        : EXPENSE_TYPES.has(tt.toLowerCase())
          ? 'expense'
          : 'other'
      : 'other';
    const rawSource = typeof r.source === 'string' && r.source.trim() ? r.source.trim() : null;
    return {
      id: String(r.id ?? ''),
      date: fmtDate(r.transaction_date as string | null),
      amount: toNumber(r.amount, 0),
      transactionType: tt,
      classifiedDirection: classified,
      category: (r.category as string | null) ?? null,
      vendorName: (r.vendor_name as string | null) ?? null,
      description:
        typeof r.description === 'string' && (r.description as string).trim()
          ? (r.description as string).slice(0, 240)
          : null,
      memo:
        typeof r.memo === 'string' && (r.memo as string).trim()
          ? (r.memo as string).slice(0, 240)
          : typeof r.description === 'string' && (r.description as string).trim()
            ? (r.description as string).slice(0, 240)
            : null,
      fundType: (r.fund_type as string | null) ?? null,
      programArea: (r.program_area as string | null) ?? null,
      sourceProvider: rawSource,
    };
  });

  const filtered =
    direction === 'income' || direction === 'expense'
      ? transactions.filter((t) => t.classifiedDirection === direction)
      : transactions;

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      count: filtered.length,
      transactions: filtered,
    },
    provenance: {
      source: 'financial_transactions',
      asOf: new Date().toISOString(),
    },
  };
};

export const getBurnSummaryHandler: CapabilityHandler = async (_args, ctx) => {
  const now = Date.now();
  const since30dDate = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [recurringRes, txnRes] = await Promise.all([
    ctx.db
      .from('recurring_expenses')
      .select('id, name, amount, frequency, category, status, next_due')
      .eq('nonprofit_id', ctx.nonprofitId!),
    ctx.db
      .from('financial_transactions')
      .select('amount, transaction_type, transaction_date, category')
      .eq('nonprofit_id', ctx.nonprofitId!)
      .gte('transaction_date', since30dDate)
      .limit(500),
  ]);

  if (recurringRes.error) {
    return {
      ok: false,
      error: recurringRes.error.message || 'Failed to load recurring expenses',
    };
  }
  if (txnRes.error) {
    return {
      ok: false,
      error: txnRes.error.message || 'Failed to load 30d transactions',
    };
  }

  const recurringRows = Array.isArray(recurringRes.data) ? recurringRes.data : [];
  const txnRows = Array.isArray(txnRes.data) ? txnRes.data : [];

  let recurringMonthlyTotal = 0;
  let activeCount = 0;
  const recurringByCategory: Record<string, number> = {};
  for (const raw of recurringRows) {
    const r = raw as Record<string, unknown>;
    const status = (r.status as string | null) ?? 'active';
    if (status && status !== 'active') continue;
    activeCount += 1;
    // recurring_expenses.amount is stored in integer cents on Postgres; convert to major USD.
    const amount = toNumber(r.amount, 0) / 100;
    const freq = ((r.frequency as string | null) ?? 'monthly').toLowerCase();
    const factor = FREQUENCY_TO_MONTHLY_FACTOR[freq] ?? 1;
    const monthly = amount * factor;
    recurringMonthlyTotal += monthly;
    const category = ((r.category as string | null) ?? 'uncategorized').toLowerCase();
    recurringByCategory[category] = (recurringByCategory[category] ?? 0) + monthly;
  }

  let last30dExpenseSum = 0;
  let last30dIncomeSum = 0;
  for (const raw of txnRows) {
    const r = raw as Record<string, unknown>;
    const tt = ((r.transaction_type as string | null) ?? '').toLowerCase();
    const amt = toNumber(r.amount, 0);
    if (EXPENSE_TYPES.has(tt)) last30dExpenseSum += amt;
    else if (INCOME_TYPES.has(tt)) last30dIncomeSum += amt;
  }

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      recurringMonthlyTotal: Math.round(recurringMonthlyTotal),
      recurringByCategory: Object.fromEntries(
        Object.entries(recurringByCategory).map(([k, v]) => [k, Math.round(v)]),
      ),
      recurringActiveCount: activeCount,
      last30dExpenseSum: Math.round(last30dExpenseSum),
      last30dIncomeSum: Math.round(last30dIncomeSum),
      last30dNet: Math.round(last30dIncomeSum - last30dExpenseSum),
      limitations: [
        'This is a recurring-expense and last-30-day transaction summary only.',
        'It does not include verified cash balance, reserves, restricted funds, or runway.',
        'Use it to discuss burn signals, not to promise how long cash will last.',
      ],
    },
    provenance: {
      source: 'recurring_expenses,financial_transactions',
      asOf: new Date().toISOString(),
    },
  };
};

export const getProgramCostSnapshotHandler: CapabilityHandler = async (args, ctx) => {
  const windowDays = clampLimit(args.window_days, 7, 180, 90);
  const horizonYmd = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const { data, error } = await ctx.db
    .from('financial_transactions')
    .select('amount, transaction_date, transaction_type, category, program_area')
    .eq('nonprofit_id', ctx.nonprofitId!)
    .gte('transaction_date', horizonYmd)
    .limit(3500);

  if (error) {
    return { ok: false, error: error.message || 'Failed to load transactions' };
  }

  const rows = Array.isArray(data) ? data : [];
  let totalExpenseUsd = 0;
  let programDirectUsd = 0;
  const buckets = new Map<string, number>();

  for (const raw of rows) {
    const r = raw as Record<string, unknown>;
    const tt = ((r.transaction_type as string | null) ?? '').toLowerCase();
    if (!EXPENSE_TYPES.has(tt)) continue;
    const amt = Math.abs(toNumber(r.amount, 0));
    if (!Number.isFinite(amt)) continue;
    totalExpenseUsd += amt;
    const area =
      typeof r.program_area === 'string' && (r.program_area as string).trim()
        ? (r.program_area as string).trim()
        : '';
    if (area) {
      programDirectUsd += amt;
      buckets.set(area, (buckets.get(area) ?? 0) + amt);
    }
  }

  const unallocatedUsd = Math.max(0, totalExpenseUsd - programDirectUsd);
  const programDirectPct =
    totalExpenseUsd > 0 ? Math.round((programDirectUsd / totalExpenseUsd) * 1000) / 10 : 0;
  const unallocatedOverheadPct =
    totalExpenseUsd > 0 ? Math.round((unallocatedUsd / totalExpenseUsd) * 1000) / 10 : 0;
  const byProgram = [...buckets.entries()]
    .map(([label, v]) => ({ label, totalUsd: Math.round(v * 100) / 100 }))
    .sort((a, b) => b.totalUsd - a.totalUsd)
    .slice(0, 12);

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      windowDays,
      totalExpenseUsd: Math.round(totalExpenseUsd),
      programDirectUsd: Math.round(programDirectUsd),
      unallocatedUsd: Math.round(unallocatedUsd),
      programDirectPct,
      unallocatedOverheadPct,
      benchmarks: {
        federalDeMinimisIndirectPct: 15,
        donorOverheadCautionPct: 35,
      },
      byProgram,
    },
    provenance: {
      source: 'financial_transactions',
      asOf: new Date().toISOString(),
    },
  };
};
