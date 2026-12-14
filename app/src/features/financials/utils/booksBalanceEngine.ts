/**
 * Canonical financial mapping, multi-ERP deduplication, and 4-invariant balance engine.
 *
 * Translates bank feeds (Plaid), general-ledger ERPs (QuickBooks, Sage Intacct,
 * Blackbaud Financial Edge, Xero, NetSuite), and processors (Stripe) into one
 * balanced CPA-readiness model. Pure: no I/O, zero `any`, zero em dashes.
 */
import { FUNCTIONAL_COVERAGE_THRESHOLD } from './form990Utils';
import type {
  BalanceInvariantCheck,
  BalanceTxnInput,
  BankBookOverlapResult,
  BooksBalanceSummary,
  EvaluateBooksBalanceInput,
  FunctionalCoverageSummary,
  LedgerSourceRole,
} from './booksBalanceTypes';

export type * from './booksBalanceTypes';

const GL_SOURCES = new Set([
  'quickbooks',
  'qbo',
  'sageintacct',
  'sage_intacct',
  'financialedge',
  'financial_edge',
  'xero',
  'netsuite',
]);
const BANK_SOURCES = new Set(['plaid', 'bank', 'ramp', 'brex']);
const PROCESSOR_SOURCES = new Set(['stripe', 'givebutter', 'paypal', 'square', 'zeffy']);
const BALANCE_TOLERANCE = 0.005;
const OVERLAP_WINDOW_DAYS = 3;
const DEFAULT_RECEIPT_THRESHOLD = 75;

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function dayEpoch(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const datePart = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  const ms = Date.parse(`${datePart}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.floor(ms / 86_400_000) : null;
}

function formatMoney(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? '-' : ''}$${formatted}`;
}

export function classifySourceRole(source: string | null | undefined): LedgerSourceRole {
  const clean = (source ?? '').trim().toLowerCase();
  if (!clean || clean === 'manual') return 'manual';
  if (GL_SOURCES.has(clean) || clean.includes('quickbook') || clean.includes('intacct'))
    return 'gl';
  if (BANK_SOURCES.has(clean)) return 'bank';
  if (PROCESSOR_SOURCES.has(clean)) return 'processor';
  return 'manual';
}

export function detectBankBookOverlaps(
  transactions: readonly BalanceTxnInput[],
): BankBookOverlapResult {
  const active = transactions.filter((t) => (t.status ?? '').toLowerCase() !== 'void');
  const glRows = active.filter((t) => classifySourceRole(t.source) === 'gl');
  const bankRows = active.filter((t) => classifySourceRole(t.source) === 'bank');

  if (glRows.length === 0 || bankRows.length === 0) {
    return {
      matchedPairs: 0,
      unmatchedBankCount: glRows.length > 0 ? bankRows.length : 0,
      deduplicatedCount: active.length,
      duplicateBankIds: new Set<string>(),
      deduplicatedTransactions: [...active],
    };
  }

  const usedGlIds = new Set<string>();
  const duplicateBankIds = new Set<string>();

  for (const bank of bankRows) {
    const bankAmt = Math.abs(num(bank.amount));
    const bankDay = dayEpoch(bank.transaction_date);
    const bankType = (bank.transaction_type ?? 'expense').toLowerCase();
    if (bankAmt <= 0 || bankDay === null) continue;

    const match = glRows.find((gl) => {
      if (usedGlIds.has(gl.id)) return false;
      const glType = (gl.transaction_type ?? 'expense').toLowerCase();
      if (glType !== bankType) return false;
      const glAmt = Math.abs(num(gl.amount));
      if (Math.abs(glAmt - bankAmt) > BALANCE_TOLERANCE) return false;
      const glDay = dayEpoch(gl.transaction_date);
      if (glDay === null) return false;
      return Math.abs(glDay - bankDay) <= OVERLAP_WINDOW_DAYS;
    });

    if (match) {
      usedGlIds.add(match.id);
      duplicateBankIds.add(bank.id);
    }
  }

  const deduplicatedTransactions = active.filter((t) => !duplicateBankIds.has(t.id));
  return {
    matchedPairs: duplicateBankIds.size,
    unmatchedBankCount: bankRows.length - duplicateBankIds.size,
    deduplicatedCount: deduplicatedTransactions.length,
    duplicateBankIds,
    deduplicatedTransactions,
  };
}

function summarizeFunctionalCoverage(
  transactions: readonly BalanceTxnInput[],
  receiptThreshold: number,
): FunctionalCoverageSummary {
  let totalExpenses = 0;
  let taggedExpenses = 0;
  let program = 0;
  let management = 0;
  let fundraising = 0;
  let uncodedCount = 0;
  let missingReceiptsCount = 0;

  for (const txn of transactions) {
    if ((txn.transaction_type ?? 'expense').toLowerCase() !== 'expense') continue;
    const amt = Math.abs(num(txn.amount));
    if (amt <= 0) continue;
    totalExpenses += amt;

    const fn = (txn.function_type ?? '').trim().toLowerCase();
    if (fn === 'program') {
      program += amt;
      taggedExpenses += amt;
    } else if (fn === 'management' || fn === 'management_general') {
      management += amt;
      taggedExpenses += amt;
    } else if (fn === 'fundraising') {
      fundraising += amt;
      taggedExpenses += amt;
    } else {
      uncodedCount += 1;
    }

    const hasReceipt = Boolean(txn.receipt_url && txn.receipt_url.trim());
    if (amt >= receiptThreshold && !hasReceipt) {
      missingReceiptsCount += 1;
    }
  }

  const coverageRatio = totalExpenses > 0 ? taggedExpenses / totalExpenses : 0;
  return {
    totalExpenses,
    taggedExpenses,
    coveragePct: Math.round(coverageRatio * 100),
    meetsThreshold: totalExpenses > 0 && coverageRatio >= FUNCTIONAL_COVERAGE_THRESHOLD,
    program,
    management,
    fundraising,
    uncodedCount,
    missingReceiptsCount,
  };
}

function checkBuilder(id: BalanceInvariantCheck['id'], label: string) {
  return (status: BalanceInvariantCheck['status'], metric: string, detail: string) => ({
    id,
    label,
    status,
    metric,
    detail,
  });
}

const TB_EMPTY =
  'Connect QuickBooks, Sage Intacct, or Financial Edge to verify debits equal credits.';
const DEDUP_EMPTY =
  'Connect Plaid and/or your accounting system to reconcile bank cash against the ledger.';
const DEDUP_OK =
  'All bank lines pair cleanly with general-ledger entries with zero double-counting.';
const BACKING_EMPTY =
  'Connect a bank account to prove cash covers 100% of restricted fund balances.';
const CODING_EMPTY =
  'Sync or record expenses to compute real Program / M&G / Fundraising coverage.';

export function evaluateBooksBalance(input: EvaluateBooksBalanceInput): BooksBalanceSummary {
  const receiptThreshold = input.receiptThresholdDollars ?? DEFAULT_RECEIPT_THRESHOLD;
  const sourceSet = new Set<string>();
  for (const p of input.connectedProviders ?? []) {
    if (p.trim()) sourceSet.add(p.trim().toLowerCase());
  }
  for (const t of input.transactions) {
    const src = (t.source ?? '').trim().toLowerCase();
    if (src && classifySourceRole(src) !== 'manual') sourceSet.add(src);
  }
  const connectedSources = [...sourceSet].sort();
  const hasGlSource = connectedSources.some((s) => classifySourceRole(s) === 'gl');
  const hasBankSource = connectedSources.some((s) => classifySourceRole(s) === 'bank');

  // 1. Trial Balance invariant (Dr = Cr)
  const tb = checkBuilder('trial_balance', 'Trial Balance (Debits = Credits)');
  const tbLines = input.trialBalanceLines ?? [];
  const totalDebit = tbLines.reduce((sum, line) => sum + num(line.debit), 0);
  const totalCredit = tbLines.reduce((sum, line) => sum + num(line.credit), 0);
  const hasTb = tbLines.length > 0;
  const trialBalanceVariance = hasTb ? Math.round((totalDebit - totalCredit) * 100) / 100 : null;
  const tbBalanced = hasTb && Math.abs(trialBalanceVariance ?? 0) < BALANCE_TOLERANCE;
  const tbOkMsg = `${tbLines.length} accounts balanced: Dr ${formatMoney(totalDebit)} = Cr ${formatMoney(totalCredit)}.`;
  const tbFailMsg = `Debits (${formatMoney(totalDebit)}) and credits (${formatMoney(totalCredit)}) do not balance.`;
  const tbCheck = !hasTb
    ? tb('needs_data', 'No period synced', TB_EMPTY)
    : tbBalanced
      ? tb('pass', '$0.00 diff', tbOkMsg)
      : tb('fail', `${formatMoney(trialBalanceVariance ?? 0)} diff`, tbFailMsg);

  // 2. Bank <-> Books Deduplication invariant
  const dedup = checkBuilder('bank_book_dedup', 'Bank & Books Tie-Out');
  const overlap = detectBankBookOverlaps(input.transactions);
  const warnMsg = `${overlap.matchedPairs} bank lines paired with books; ${overlap.unmatchedBankCount} bank lines still need matching.`;
  const singleMsg = hasGlSource
    ? 'Single general-ledger feed active with zero cross-source overlap.'
    : 'Bank feed active; connect your books to verify bank-to-book tie-out.';
  const dedupCheck =
    !hasBankSource && !hasGlSource
      ? dedup('needs_data', 'No feed connected', DEDUP_EMPTY)
      : hasBankSource && hasGlSource
        ? overlap.unmatchedBankCount === 0
          ? dedup('pass', `${overlap.matchedPairs} matched`, DEDUP_OK)
          : dedup('warn', `${overlap.unmatchedBankCount} unmatched`, warnMsg)
        : dedup('pass', `${overlap.deduplicatedCount} rows`, singleMsg);

  // 3. Restricted Cash Backing invariant
  const backing = checkBuilder('restricted_backing', 'Restricted Funds Cash Backing');
  const restrictedTotal = (input.funds ?? [])
    .filter((f) => {
      const r = (f.restriction_type ?? '').toLowerCase();
      return r.includes('restrict') && !r.includes('unrestrict') && !r.includes('without');
    })
    .reduce((sum, f) => sum + Math.max(0, num(f.balance ?? f.current_balance)), 0);
  const bankCashBalance =
    typeof input.bankCashBalance === 'number' && Number.isFinite(input.bankCashBalance)
      ? input.bankCashBalance
      : null;
  const backOkMsg = `${formatMoney(bankCashBalance ?? 0)} bank cash covers ${formatMoney(restrictedTotal)} in restricted funds.`;
  const backFailMsg = `Bank cash (${formatMoney(bankCashBalance ?? 0)}) is below restricted funds (${formatMoney(restrictedTotal)}).`;
  const backingCheck =
    bankCashBalance === null
      ? backing('needs_data', 'Cash unknown', BACKING_EMPTY)
      : bankCashBalance + BALANCE_TOLERANCE >= restrictedTotal
        ? backing('pass', '100% backed', backOkMsg)
        : backing('fail', `${formatMoney(bankCashBalance - restrictedTotal)} short`, backFailMsg);

  // 4. Functional Coding & Receipt Readiness (Form 990 Part IX)
  const coding = checkBuilder('cpa_coding', 'Form 990 Part IX & Receipts');
  const functional = summarizeFunctionalCoverage(
    overlap.deduplicatedTransactions,
    receiptThreshold,
  );
  const codeOkMsg = `Exceeds 80% real-data bar with all expenses >= $${receiptThreshold} carrying receipts.`;
  const codeWarnMsg = `${functional.uncodedCount} uncoded expenses and ${functional.missingReceiptsCount} missing receipts (>= $${receiptThreshold}).`;
  const codingCheck =
    functional.totalExpenses <= 0
      ? coding('needs_data', 'No expenses yet', CODING_EMPTY)
      : functional.meetsThreshold && functional.missingReceiptsCount === 0
        ? coding('pass', `${functional.coveragePct}% tagged`, codeOkMsg)
        : coding('warn', `${functional.coveragePct}% tagged`, codeWarnMsg);

  const invariants: BalanceInvariantCheck[] = [tbCheck, dedupCheck, backingCheck, codingCheck];
  const passingCount = invariants.filter((c) => c.status === 'pass').length;

  return {
    connectedSources,
    hasGlSource,
    hasBankSource,
    passingCount,
    totalChecks: invariants.length,
    trialBalanceVariance,
    totalDebit,
    totalCredit,
    overlap,
    functional,
    restrictedTotal,
    bankCashBalance,
    invariants,
    cpaReady: passingCount === invariants.length,
  };
}

export { buildCpaBinderCsv } from './cpaBinderExport';
