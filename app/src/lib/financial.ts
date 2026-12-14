/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PURE FINANCIAL CALCULATION FUNCTIONS
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * No side effects, no state, no API calls.
 * These are the math functions that the entire financial dashboard relies on.
 * Every function here must have corresponding unit tests.
 *
 * ═══════════════════════════════════════════════════════════════════════════════
 * FOUNDER KNOWLEDGE — THE 5 MONEY LAYER CONCEPTS
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * CONCEPT 1: CENTS, NOT DOLLARS (Why we convert to integers)
 * ─────────────────────────────────────────────────────────────────────────────
 *   JavaScript (and all programming languages) cannot represent decimal numbers
 *   perfectly. This is called "floating point error."
 *
 *   Try this in a browser console:
 *     0.1 + 0.2 = 0.30000000000000004    ← NOT 0.3!
 *
 *   For a $99.99 charge, this rounding error could mean charging $99.98 or $100.00
 *   — which is either stealing from the nonprofit or overcharging the donor.
 *
 *   THE FIX: Convert dollars to cents (multiply by 100), do all math with whole
 *   numbers (integers), then convert back at the very end.
 *     $49.99 → 4999 cents → do math → convert back to $49.99
 *
 *   This is why you see `Math.round(amount * 100)` throughout this file and in
 *   our Stripe Edge Functions. Stripe itself requires amounts in cents.
 *
 * CONCEPT 2: FEE MATH (Stripe's cut on every transaction)
 * ─────────────────────────────────────────────────────────────────────────────
 *   Stripe charges: 2.9% + $0.30 per successful transaction.
 *     - The 2.9% is proportional — bigger donation = bigger fee
 *     - The $0.30 is fixed — same whether it's $1 or $10,000
 *
 *   Example on a $50 donation:
 *     Fee = ($50 × 0.029) + $0.30 = $1.45 + $0.30 = $1.75
 *     Net to nonprofit = $50.00 - $1.75 = $48.25
 *
 *   Example on a $10 donation:
 *     Fee = ($10 × 0.029) + $0.30 = $0.29 + $0.30 = $0.59
 *     Net to nonprofit = $10.00 - $0.59 = $9.41
 *     ↑ Notice: on small donations, the $0.30 fixed fee hurts more (5.9% effective)
 *
 *   The REVERSE calculation ("donor covers fees"):
 *     If the nonprofit needs exactly $50 after fees, how much do we charge?
 *     Gross = ($50 + $0.30) / (1 - 0.029) = $50.30 / 0.971 = $51.80
 *     Verify: $51.80 × 0.029 + $0.30 = $1.50 + $0.30 = $1.80 fee. $51.80 - $1.80 = $50.00 ✓
 *
 * CONCEPT 3: MIND LIGHT TAKES ZERO PLATFORM FEES
 * ─────────────────────────────────────────────────────────────────────────────
 *   BUSINESS DECISION: Mind Light does NOT take a cut from donations.
 *   The only fee deducted from a donation is Stripe's standard processing fee
 *   (2.9% + $0.30). 100% of the remainder goes to the nonprofit.
 *
 *   In Stripe Connect terms, we do NOT set an `application_fee_amount` or
 *   `application_fee_percent` on payment intents or checkout sessions.
 *   The `transfer_data.destination` sends the full net amount to the nonprofit's
 *   connected Stripe account.
 *
 *   If we ever decide to monetize via transaction fees in the future, this is
 *   where the math would change — and it MUST be a conscious business decision
 *   with clear disclosure to nonprofits.
 *
 * @module financial
 */

import { FinancialTransaction, Donation, Goal, Fund, Grant, Pledge } from '../types/financials';
import { awardedAmountOf } from './grantAwardedAmount';

// ============================================================
// DONATION CALCULATIONS
// ============================================================

/**
 * Split a donation evenly among multiple nonprofits.
 * Uses penny-precise rounding: remainder cents go to the last recipient.
 *
 * WHY "PENNY-PRECISE"?
 * ──────────────────────
 * $100 split 3 ways = $33.333... per nonprofit. But you can't send a third of
 * a cent! So we round down to $33.33 each (= $99.99 total) and give the extra
 * penny to the last recipient ($33.34). This ensures we never "lose" or
 * "create" money — the total always equals the original donation.
 *
 * The math works in CENTS (integers) to avoid floating point errors.
 *
 * Example:
 *   calculateDonationSplit(100, ['np1', 'np2', 'np3'])
 *   → 10000 cents ÷ 3 = 3333 cents each, 1 cent remainder
 *   → [{ np1: $33.33 }, { np2: $33.33 }, { np3: $33.34 }]  ← last gets remainder
 *   → Total: $100.00 ✓
 *
 * @param {number} amount - Total donation amount in dollars
 * @param {string[]} nonprofitIds - Array of nonprofit IDs to split among
 * @returns {{ nonprofitId: string, amount: number }[]} - Split allocations
 */
export function calculateDonationSplit(amount: number, nonprofitIds: string[]) {
  if (!nonprofitIds || nonprofitIds.length === 0) return [];
  if (amount <= 0) return nonprofitIds.map((id) => ({ nonprofitId: id, amount: 0 }));
  if (nonprofitIds.length === 1) return [{ nonprofitId: nonprofitIds[0], amount }];

  // CONCEPT 1 IN ACTION: Convert to cents (integers) to avoid floating point math
  // $100.00 → 10000 cents. Now all math is exact — no rounding errors.
  const totalCents = Math.round(amount * 100);
  const baseSplitCents = Math.floor(totalCents / nonprofitIds.length);
  const remainderCents = totalCents - baseSplitCents * nonprofitIds.length;

  return nonprofitIds.map((id, index) => {
    // Last recipient gets the remainder cents — pennies never disappear
    const splitCents =
      index === nonprofitIds.length - 1 ? baseSplitCents + remainderCents : baseSplitCents;
    return {
      nonprofitId: id,
      amount: splitCents / 100, // Convert back to dollars for display
    };
  });
}

/**
 * Calculate Stripe processing fees for a given amount.
 *
 * STRIPE FEE FORMULA: (grossAmount × 2.9%) + $0.30
 * ──────────────────────────────────────────────────
 * This is Stripe's standard rate for US card transactions.
 *
 * IMPORTANT — MIND LIGHT TAKES NO CUT:
 * The fee calculated here is ONLY Stripe's processing fee.
 * Mind Light does not add any platform fee on top of this.
 * The nonprofit receives: grossAmount - stripeFee = net
 *
 * Hand-check examples:
 *   $50 donation:  fee = $50 × 0.029 + $0.30  = $1.75    → nonprofit gets $48.25
 *   $100 donation: fee = $100 × 0.029 + $0.30 = $3.20    → nonprofit gets $96.80
 *   $10 donation:  fee = $10 × 0.029 + $0.30  = $0.59    → nonprofit gets $9.41
 *   $1000 donation: fee = $1000 × 0.029 + $0.30 = $29.30 → nonprofit gets $970.70
 *
 * @param {number} grossAmount - The total charge amount in dollars
 * @param {object} [options] - Fee configuration overrides
 * @param {number} [options.percentageFee=0.029] - Percentage fee (e.g., 0.029 = 2.9%)
 * @param {number} [options.fixedFee=0.30] - Fixed fee per transaction in dollars
 * @returns {{ gross: number, fee: number, net: number }}
 */
export function calculateStripeFees(
  grossAmount: number,
  options: { percentageFee?: number; fixedFee?: number } = {},
) {
  const { percentageFee = 0.029, fixedFee = 0.3 } = options;

  if (grossAmount <= 0) return { gross: 0, fee: 0, net: 0 };

  // The formula: fee = (amount × percentage) + fixed
  // roundCurrency ensures we get exact cents (see CONCEPT 1)
  const fee = roundCurrency(grossAmount * percentageFee + fixedFee);
  const net = roundCurrency(grossAmount - fee);

  return { gross: grossAmount, fee, net };
}

/**
 * Calculate the amount to charge so the nonprofit receives exactly the target net amount
 * after Stripe fees are deducted. (Donor covers fees scenario.)
 *
 * WHY THIS MATH WORKS — THE ALGEBRA:
 * ────────────────────────────────────
 * We know:  net = gross - fee
 * We know:  fee = (gross × 0.029) + $0.30
 *
 * So:       net = gross - (gross × 0.029) - $0.30
 *           net = gross × (1 - 0.029) - $0.30
 *           net + $0.30 = gross × 0.971
 *           gross = (net + $0.30) / 0.971
 *
 * Example: Nonprofit needs exactly $50:
 *   gross = ($50 + $0.30) / (1 - 0.029) = $50.30 / 0.971 = $51.80
 *   Verify: fee on $51.80 = ($51.80 × 0.029) + $0.30 = $1.50 + $0.30 = $1.80
 *           $51.80 - $1.80 = $50.00 ✓  ← Nonprofit gets exactly $50
 *
 * This is the "donor covers fees" feature. The donor sees $51.80 on their
 * credit card statement, and the nonprofit receives the full $50.00.
 *
 * MIND LIGHT TAKES NO CUT: The extra $1.80 goes entirely to Stripe.
 * We do not add an application_fee on top.
 *
 * @param {number} targetNet - The desired net amount after fees
 * @param {object} [options] - Fee configuration overrides
 * @param {number} [options.percentageFee=0.029]
 * @param {number} [options.fixedFee=0.30]
 * @returns {number} - The gross amount to charge
 */
export function calculateGrossForTargetNet(
  targetNet: number,
  options: { percentageFee?: number; fixedFee?: number } = {},
) {
  const { percentageFee = 0.029, fixedFee = 0.3 } = options;

  if (targetNet <= 0) return 0;

  // The reverse formula: gross = (targetNet + fixedFee) / (1 - percentageFee)
  return roundCurrency((targetNet + fixedFee) / (1 - percentageFee));
}

// ============================================================
// EXPENSE & REVENUE AGGREGATION
// ============================================================

/**
 * Aggregate transactions by category and compute totals + percentages.
 *
 * @param {Array<{ amount: number|string, category: string, transaction_type: string }>} transactions
 * @param {'expense'|'income'} type - Filter by transaction type
 * @returns {{ byCategory: Record<string, { amount: number, percentage: number }>, total: number }}
 */
export function aggregateByCategory(
  transactions: FinancialTransaction[],
  type: 'expense' | 'income' = 'expense',
) {
  const filtered = (transactions || []).filter((t) => t.transaction_type === type);

  const categoryTotals: Record<string, number> = {};
  filtered.forEach((t) => {
    const cat = (t.category || 'other').toLowerCase();
    categoryTotals[cat] = (categoryTotals[cat] || 0) + Math.abs(Number(t.amount || 0));
  });

  const total = Object.values(categoryTotals).reduce((a, b) => a + b, 0);

  const byCategory = {};
  Object.entries(categoryTotals).forEach(([cat, amount]) => {
    byCategory[cat] = {
      amount: roundCurrency(amount),
      percentage: total > 0 ? Math.round((amount / total) * 100) : 0,
    };
  });

  return { byCategory, total: roundCurrency(total) };
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A ledger date as the calendar day it names, in local time.
 *
 * `transaction_date` is a Postgres DATE, so PostgREST returns '2026-02-01'.
 * `new Date('2026-02-01')` reads that as UTC midnight, which west of UTC is the
 * evening of Jan 31, so a gift on the 1st fell out of "this month" and a Jan 1
 * expense fell out of year-to-date (FIN-1). Every window here is built in local
 * time, so a day-only string is read the same way. A string with a time part
 * is an instant and is parsed as one. Null for anything unreadable.
 */
export function parseLedgerDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const m = DATE_ONLY.exec(value.trim());
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const local = new Date(y, mo - 1, d);
    return local.getMonth() === mo - 1 && local.getDate() === d ? local : null;
  }
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/**
 * Filter transactions within a date range and sum amounts.
 *
 * @param {Array<{ amount: number|string, transaction_date: string, transaction_type: string }>} transactions
 * @param {Date} startDate - Inclusive start
 * @param {Date} endDate - Inclusive end
 * @param {'expense'|'income'|null} type - Optional type filter
 * @returns {number} - Sum of absolute amounts
 */
export function sumTransactionsInRange(
  transactions: FinancialTransaction[],
  startDate: Date,
  endDate: Date,
  type: 'expense' | 'income' | null = null,
) {
  return (transactions || [])
    .filter((t) => {
      const d = parseLedgerDate(t.transaction_date);
      const inRange = d !== null && d >= startDate && d <= endDate;
      const matchesType = type ? t.transaction_type === type : true;
      return inRange && matchesType;
    })
    .reduce((sum, t) => sum + Math.abs(Number(t.amount || 0)), 0);
}

/**
 * Calculate current-month and year-to-date expense totals from transactions.
 *
 * @param {Array} transactions - Transaction records
 * @param {Date} [now] - Override "now" for testing
 * @returns {{ thisMonth: number, ytd: number }}
 */
export function calculateExpenseTotals(
  transactions: FinancialTransaction[],
  now: Date = new Date(),
) {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const thisMonth = sumTransactionsInRange(transactions, startOfMonth, endOfDay, 'expense');
  const ytd = sumTransactionsInRange(transactions, startOfYear, endOfDay, 'expense');

  return { thisMonth: roundCurrency(thisMonth), ytd: roundCurrency(ytd) };
}

/**
 * Calculate current-month and year-to-date revenue totals from transactions,
 * broken down by restriction category.
 *
 * @param {Array} transactions - Transaction records
 * @param {Date} [now] - Override "now" for testing
 * @returns {{ thisMonth: number, ytd: number, restricted: number, unrestricted: number }}
 */
export function calculateRevenueTotals(
  transactions: FinancialTransaction[],
  now: Date = new Date(),
) {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const incomeTransactions = (transactions || []).filter((t) => t.transaction_type === 'income');

  const thisMonth = sumTransactionsInRange(incomeTransactions, startOfMonth, endOfDay);
  const ytd = sumTransactionsInRange(incomeTransactions, startOfYear, endOfDay);

  const restricted = incomeTransactions
    .filter(
      (t) => t.fund_type === 'temporarily_restricted' || t.fund_type === 'permanently_restricted',
    )
    .reduce((sum, t) => sum + Math.abs(Number(t.amount || 0)), 0);

  const unrestricted = incomeTransactions
    .filter((t) => t.fund_type === 'unrestricted' || !t.fund_type)
    .reduce((sum, t) => sum + Math.abs(Number(t.amount || 0)), 0);

  return {
    thisMonth: roundCurrency(thisMonth),
    ytd: roundCurrency(ytd),
    restricted: roundCurrency(restricted),
    unrestricted: roundCurrency(unrestricted),
  };
}

// ============================================================
// BURN RATE & RUNWAY
// ============================================================

/**
 * Calculate average monthly burn rate from the last N months of expense transactions.
 *
 * @param {Array} transactions - Expense transactions
 * @param {number} [months=6] - Lookback window
 * @param {Date} [now] - Override now for testing
 * @returns {{ avgMonthlyBurn: number, avgWeeklyBurn: number }}
 */
export function calculateBurnRate(
  transactions: FinancialTransaction[],
  months: number = 6,
  now: Date = new Date(),
) {
  const lookback = new Date(now.getFullYear(), now.getMonth() - months, 1);
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const totalExpenses = sumTransactionsInRange(transactions, lookback, endOfDay, 'expense');
  const avgMonthlyBurn = totalExpenses / months;

  return {
    avgMonthlyBurn: roundCurrency(avgMonthlyBurn),
    avgWeeklyBurn: roundCurrency(avgMonthlyBurn / 4.33),
  };
}

/**
 * Calculate how many months of cash runway remain given current burn rate.
 *
 * @param {number} cashOnHand - Current cash balance
 * @param {number} avgMonthlyBurn - Average monthly expenses
 * @returns {number} - Months of runway (Infinity if burn is 0)
 */
export function calculateRunway(cashOnHand: number, avgMonthlyBurn: number) {
  if (avgMonthlyBurn <= 0) return Infinity;
  if (cashOnHand <= 0) return 0;
  return Math.round((cashOnHand / avgMonthlyBurn) * 10) / 10; // 1 decimal place
}

// ============================================================
// PLEDGE & CAMPAIGN CALCULATIONS
// ============================================================

/**
 * Determine which pledges are overdue based on their expected payment date.
 *
 * @param {Array<{ id: string, expected_date: string, amount: number, status: string }>} pledges
 * @param {Date} [now] - Override now for testing
 * @returns {{ overdue: Array, overdueTotal: number, overdueCount: number }}
 */
export function calculateOverduePledges(pledges: Pledge[], now: Date = new Date()) {
  const overdue = (pledges || []).filter((p) => {
    if (p.status === 'paid' || p.status === 'cancelled') return false;
    const expectedDate = new Date(p.expected_date);
    return expectedDate < now;
  });

  const overdueTotal = overdue.reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return {
    overdue,
    overdueTotal: roundCurrency(overdueTotal),
    overdueCount: overdue.length,
  };
}

/**
 * Calculate total secured pledges for a campaign's gift range chart.
 *
 * @param {Array<{ amount: number, status: string }>} pledges
 * @returns {{ secured: number, pending: number, total: number }}
 */
export function calculateSecuredPledges(pledges: Pledge[]) {
  const secured = (pledges || [])
    .filter((p) => p.status === 'paid' || p.status === 'committed')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const pending = (pledges || [])
    .filter((p) => p.status === 'pledged' || p.status === 'pending')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return {
    secured: roundCurrency(secured),
    pending: roundCurrency(pending),
    total: roundCurrency(secured + pending),
  };
}

/**
 * Calculate campaign progress metrics.
 *
 * @param {number} raised - Amount raised so far
 * @param {number} goal - Campaign goal amount
 * @param {string|Date} endDate - Campaign end date
 * @param {Date} [now] - Override now for testing
 * @returns {{ percentComplete: number, daysLeft: number, dailyTarget: number, onTrack: boolean }}
 */
export function calculateCampaignProgress(
  raised: number,
  goal: number,
  endDate: string | Date,
  now: Date = new Date(),
) {
  const percentComplete = goal > 0 ? Math.min(100, Math.round((raised / goal) * 1000) / 10) : 0;

  const end = new Date(endDate);
  const daysLeft = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));

  const remaining = Math.max(0, goal - raised);
  const dailyTarget = daysLeft > 0 ? roundCurrency(remaining / daysLeft) : 0;

  // On track = current pace would reach goal by end date
  const start = new Date(end);
  start.setFullYear(start.getFullYear() - 1); // Assume 1-year campaign for pace calc
  const elapsed = Math.max(1, Math.ceil((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  const totalDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const expectedProgress = (elapsed / totalDays) * goal;
  const onTrack = raised >= expectedProgress * 0.9; // Within 10% of expected pace

  return { percentComplete, daysLeft, dailyTarget, onTrack };
}

// ============================================================
// DONATION STATISTICS
// ============================================================

/**
 * Calculate donation aggregate statistics.
 *
 * @param {Array<{ amount: number|string, created_at: string, status: string, is_recurring: boolean, donor_email?: string, donor_name?: string }>} donations
 * @param {Date} [now] - Override now for testing
 * @returns {{ totalYTD: number, totalThisMonth: number, pendingAmount: number, recurringMonthly: number, donorCount: number, avgDonation: number }}
 */
export function calculateDonationStats(donations: Donation[], now: Date = new Date()) {
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const completed = (donations || []).filter((d) => d.status === 'completed');
  const pending = (donations || []).filter((d) => d.status === 'pending');
  const recurring = (donations || []).filter((d) => d.is_recurring && d.status === 'completed');

  const totalYTD = completed
    .filter((d) => new Date(d.created_at) >= startOfYear)
    .reduce((sum, d) => sum + Number(d.amount || 0), 0);

  const totalThisMonth = completed
    .filter((d) => new Date(d.created_at) >= startOfMonth)
    .reduce((sum, d) => sum + Number(d.amount || 0), 0);

  const pendingAmount = pending.reduce((sum, d) => sum + Number(d.amount || 0), 0);
  const recurringMonthly = recurring.reduce((sum, d) => sum + Number(d.amount || 0), 0);

  const uniqueDonors = new Set(
    (donations || []).map((d) => d.donor_email || d.donor_name).filter(Boolean),
  ).size;

  return {
    totalYTD: roundCurrency(totalYTD),
    totalThisMonth: roundCurrency(totalThisMonth),
    pendingAmount: roundCurrency(pendingAmount),
    recurringMonthly: roundCurrency(recurringMonthly),
    donorCount: uniqueDonors,
    avgDonation: completed.length > 0 ? roundCurrency(totalYTD / completed.length) : 0,
  };
}

// ============================================================
// GOAL TRACKING
// ============================================================

/**
 * Calculate aggregate progress across multiple financial goals.
 *
 * @param {Array<{ target_amount: number|string, current_amount: number|string }>} goals
 * @returns {{ totalTarget: number, totalProgress: number, overallPercentage: number, goalCount: number }}
 */
export function calculateGoalProgress(goals: Goal[]) {
  const totalTarget = (goals || []).reduce((sum, g) => sum + Number(g.target_amount || 0), 0);
  const totalProgress = (goals || []).reduce((sum, g) => sum + Number(g.current_amount || 0), 0);
  const overallPercentage =
    totalTarget > 0 ? Math.round((totalProgress / totalTarget) * 1000) / 10 : 0;

  return {
    totalTarget: roundCurrency(totalTarget),
    totalProgress: roundCurrency(totalProgress),
    overallPercentage,
    goalCount: (goals || []).length,
  };
}

// ============================================================
// FUND ACCOUNTING
// ============================================================

/**
 * Calculate fund totals by restriction type.
 *
 * @param {Array<{ type: string, balance: number|string }>} funds
 * @returns {{ unrestricted: number, temporarily: number, permanently: number, total: number }}
 */
export function calculateFundTotals(funds: Fund[]) {
  const sumByType = (type) =>
    (funds || [])
      .filter((f) => f.type === type)
      .reduce((sum, f) => sum + Number(f.balance || 0), 0);

  const unrestricted = roundCurrency(sumByType('unrestricted'));
  const temporarily = roundCurrency(sumByType('temporarily'));
  const permanently = roundCurrency(sumByType('permanently'));

  return {
    unrestricted,
    temporarily,
    permanently,
    total: roundCurrency(unrestricted + temporarily + permanently),
  };
}

// ============================================================
// GRANT STATISTICS
// ============================================================

/** A row from either grant table, as far as matching needs it. */
export interface GrantSourceRow {
  id?: string | null;
  status?: string | null;
  amount_requested?: number | string | null;
  amount_awarded?: number | string | null;
  program_id?: string | null;
}

/**
 * The applications that are not already on the books as a grant record.
 *
 * When both lists come from the unified `nonprofit_grant_applications` table
 * (or share an `id`), rows with an `id` already present in `grants` are
 * deduplicated across all statuses before falling back to the legacy
 * `(awarded, program_id, amount)` match for rows without IDs.
 */
export function applicationsNotOnTheBooks<A extends GrantSourceRow>(
  grants: readonly GrantSourceRow[],
  applications: readonly A[],
): A[] {
  const recordedIds = new Set(
    (grants || [])
      .map((g) => g.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0),
  );
  const recorded = (grants || []).filter((g) => g.status === 'awarded');
  const used = new Set<number>();
  return (applications || []).filter((a) => {
    if (a.id && recordedIds.has(a.id)) return false;
    if (a.status !== 'awarded') return true;
    const amount = awardedAmountOf(a);
    const i = recorded.findIndex(
      (g, idx) =>
        !used.has(idx) &&
        (g.program_id ?? null) === (a.program_id ?? null) &&
        Number(g.amount_requested ?? NaN) === amount,
    );
    if (i === -1) return true;
    used.add(i);
    return false;
  });
}

/** Waiting on a funder, in either table's words (`in_review` is the applications' own). */
const PENDING_GRANT_STATUSES = ['submitted', 'pending', 'in_review', 'reviewing'];

/**
 * Calculate grant pipeline statistics.
 *
 * Rows may come from `nonprofit_grants`, which has no `amount_awarded` column
 * (an awarded grant is worth its `amount_requested` there), or from
 * `nonprofit_grant_applications`, which does; `awardedAmountOf` reads both.
 * Application statuses like `saved` and `in_progress` are neither pending nor
 * decided: they count in the pipeline and the requested total only.
 *
 * @param {Array<{ amount_awarded?: number|string|null, amount_requested: number|string, status: string }>} grants
 * @returns {{ totalAwarded: number, totalPending: number, totalRequested: number, awardedCount: number, pendingCount: number, pipelineCount: number, successRate: number }}
 */
export function calculateGrantStats(grants: Grant[]) {
  const awarded = (grants || []).filter((g) => g.status === 'awarded');
  const pending = (grants || []).filter((g) => PENDING_GRANT_STATUSES.includes(g.status));
  const decided = (grants || []).filter((g) =>
    ['awarded', 'rejected', 'declined'].includes(g.status),
  );

  return {
    totalAwarded: roundCurrency(awarded.reduce((sum, g) => sum + awardedAmountOf(g), 0)),
    totalPending: roundCurrency(
      pending.reduce((sum, g) => sum + Number(g.amount_requested || 0), 0),
    ),
    totalRequested: roundCurrency(
      (grants || []).reduce((sum, g) => sum + Number(g.amount_requested || 0), 0),
    ),
    awardedCount: awarded.length,
    pendingCount: pending.length,
    pipelineCount: (grants || []).length,
    successRate: decided.length > 0 ? Math.round((awarded.length / decided.length) * 100) : 0,
  };
}

// ============================================================
// BUDGET VS ACTUALS
// ============================================================

/**
 * Compare budgeted amounts to actual spending.
 *
 * @param {number} budgetedAmount - Total budget
 * @param {number} actualSpent - Actual amount spent
 * @returns {{ utilization: number, remaining: number, overBudget: boolean, variance: number, variancePercent: number }}
 */
export function calculateBudgetVariance(budgetedAmount: number, actualSpent: number) {
  const utilization =
    budgetedAmount > 0 ? Math.round((actualSpent / budgetedAmount) * 1000) / 10 : 0;
  const remaining = roundCurrency(budgetedAmount - actualSpent);
  const variance = roundCurrency(budgetedAmount - actualSpent);
  const variancePercent =
    budgetedAmount > 0 ? Math.round((variance / budgetedAmount) * 1000) / 10 : 0;

  return {
    utilization,
    remaining,
    overBudget: actualSpent > budgetedAmount,
    variance,
    variancePercent,
  };
}

// ============================================================
// REFUND CALCULATIONS
// ============================================================

/**
 * Apply a refund to a split donation, deducting from the correct nonprofit(s).
 *
 * @param {number} refundAmount - Amount to refund
 * @param {Array<{ nonprofitId: string, amount: number }>} originalSplits - Original donation splits
 * @param {string|null} targetNonprofitId - Specific nonprofit to refund (null = proportional)
 * @returns {Array<{ nonprofitId: string, refundAmount: number, remainingBalance: number }>}
 */
export function calculateRefundAllocation(
  refundAmount: number,
  originalSplits: { nonprofitId: string; amount: number }[],
  targetNonprofitId: string | null = null,
) {
  if (!originalSplits || originalSplits.length === 0) return [];
  if (refundAmount <= 0)
    return originalSplits.map((s) => ({
      nonprofitId: s.nonprofitId,
      refundAmount: 0,
      remainingBalance: s.amount,
    }));

  if (targetNonprofitId) {
    // Refund from a specific nonprofit
    return originalSplits.map((s) => {
      if (s.nonprofitId === targetNonprofitId) {
        const actualRefund = Math.min(refundAmount, s.amount);
        return {
          nonprofitId: s.nonprofitId,
          refundAmount: roundCurrency(actualRefund),
          remainingBalance: roundCurrency(s.amount - actualRefund),
        };
      }
      return {
        nonprofitId: s.nonprofitId,
        refundAmount: 0,
        remainingBalance: s.amount,
      };
    });
  }

  // Proportional refund across all nonprofits
  const totalOriginal = originalSplits.reduce((sum, s) => sum + s.amount, 0);
  const result = originalSplits.map((s) => {
    const proportion = totalOriginal > 0 ? s.amount / totalOriginal : 0;
    const thisRefund = roundCurrency(refundAmount * proportion);
    return {
      nonprofitId: s.nonprofitId,
      refundAmount: thisRefund,
      remainingBalance: roundCurrency(s.amount - thisRefund),
    };
  });

  // Remainder reconciliation — assign rounding drift to the last recipient
  // so the total refund is always exactly the requested amount (no lost pennies)
  const totalRefunded = result.reduce((sum, r) => sum + r.refundAmount, 0);
  const drift = roundCurrency(refundAmount - totalRefunded);
  if (drift !== 0 && result.length > 0) {
    const last = result[result.length - 1];
    last.refundAmount = roundCurrency(last.refundAmount + drift);
    last.remainingBalance = roundCurrency(
      originalSplits[originalSplits.length - 1].amount - last.refundAmount,
    );
  }

  return result;
}

// ============================================================
// UTILITY
// ============================================================

/**
 * Round to 2 decimal places for currency.
 *
 * THIS IS THE FOUNDATION OF ALL MONEY MATH IN MIND LIGHT.
 * ────────────────────────────────────────────────────────
 * Why Math.round(value * 100) / 100 instead of value.toFixed(2)?
 *
 *   toFixed(2) returns a STRING, not a number. And it has rounding bugs
 *   in some browsers. Math.round is deterministic and returns a number.
 *
 * How it works:
 *   roundCurrency(48.256) → Math.round(4825.6) → 4826 → 48.26
 *   roundCurrency(1.005)  → Math.round(100.5)  → 101  → 1.01
 *
 * Every single financial calculation in this file calls this function.
 * If this function is wrong, EVERY number in the platform is wrong.
 * That's why it must be the simplest possible implementation.
 *
 * @param {number} value
 * @returns {number}
 */
export function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}
