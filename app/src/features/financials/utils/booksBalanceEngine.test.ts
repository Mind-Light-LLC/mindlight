import { describe, expect, it } from 'vitest';
import {
  buildCpaBinderCsv,
  classifySourceRole,
  detectBankBookOverlaps,
  evaluateBooksBalance,
} from './booksBalanceEngine';

describe('booksBalanceEngine', () => {
  it('classifies GL ERPs, bank feeds, and processors consistently', () => {
    expect(classifySourceRole('quickbooks')).toBe('gl');
    expect(classifySourceRole('sageintacct')).toBe('gl');
    expect(classifySourceRole('financialedge')).toBe('gl');
    expect(classifySourceRole('xero')).toBe('gl');
    expect(classifySourceRole('plaid')).toBe('bank');
    expect(classifySourceRole('stripe')).toBe('processor');
    expect(classifySourceRole('manual')).toBe('manual');
  });

  it('deduplicates overlapping Plaid and QuickBooks transactions without double-counting', () => {
    const result = detectBankBookOverlaps([
      {
        id: 'qb-1',
        source: 'quickbooks',
        transaction_type: 'expense',
        transaction_date: '2026-11-28',
        amount: -1420,
        vendor_name: 'Costco Wholesale',
      },
      {
        id: 'plaid-1',
        source: 'plaid',
        transaction_type: 'expense',
        transaction_date: '2026-11-29',
        amount: -1420,
        vendor_name: 'COSTCO WHSE',
      },
      {
        id: 'plaid-2',
        source: 'plaid',
        transaction_type: 'expense',
        transaction_date: '2026-11-30',
        amount: -215,
        vendor_name: 'Unmatched Coffee',
      },
    ]);

    expect(result.matchedPairs).toBe(1);
    expect(result.unmatchedBankCount).toBe(1);
    expect(result.duplicateBankIds.has('plaid-1')).toBe(true);
    expect(result.deduplicatedTransactions.map((t) => t.id)).toEqual(['qb-1', 'plaid-2']);
  });

  it('passes all 4 invariants when Trial Balance balances, feeds tie, cash covers restricted funds, and coding >= 80%', () => {
    const summary = evaluateBooksBalance({
      connectedProviders: ['plaid', 'quickbooks'],
      bankCashBalance: 418400,
      funds: [{ id: 'f1', name: 'Youth Grant', restriction_type: 'restricted', balance: 172000 }],
      trialBalanceLines: [
        { account_name: 'Cash', debit: 418400, credit: 0 },
        { account_name: 'Expenses', debit: 1420, credit: 0 },
        { account_name: 'Net Assets', debit: 0, credit: 419820 },
      ],
      transactions: [
        {
          id: 'qb-1',
          source: 'quickbooks',
          transaction_type: 'expense',
          transaction_date: '2026-11-28',
          amount: -1420,
          function_type: 'program',
          receipt_url: 'https://files.example/rc-882.pdf',
        },
        {
          id: 'plaid-1',
          source: 'plaid',
          transaction_type: 'expense',
          transaction_date: '2026-11-28',
          amount: -1420,
        },
      ],
    });

    expect(summary.cpaReady).toBe(true);
    expect(summary.passingCount).toBe(4);
    expect(summary.trialBalanceVariance).toBe(0);
    expect(summary.functional.coveragePct).toBe(100);
    expect(summary.overlap.matchedPairs).toBe(1);
    expect(summary.overlap.deduplicatedTransactions).toHaveLength(1);
  });

  it('flags unbalanced Trial Balance and restricted cash shortfall honestly', () => {
    const summary = evaluateBooksBalance({
      connectedProviders: ['sageintacct'],
      bankCashBalance: 50000,
      funds: [{ id: 'f1', restriction_type: 'temporarily_restricted', balance: 75000 }],
      trialBalanceLines: [
        { account_name: 'Cash', debit: 50000, credit: 0 },
        { account_name: 'Net Assets', debit: 0, credit: 49500 },
      ],
      transactions: [
        {
          id: 'si-1',
          source: 'sageintacct',
          transaction_type: 'expense',
          transaction_date: '2026-11-10',
          amount: -500,
          function_type: null,
          receipt_url: null,
        },
      ],
    });

    expect(summary.cpaReady).toBe(false);
    expect(summary.trialBalanceVariance).toBe(500);
    expect(summary.invariants.find((i) => i.id === 'trial_balance')?.status).toBe('fail');
    expect(summary.invariants.find((i) => i.id === 'restricted_backing')?.status).toBe('fail');
    expect(summary.invariants.find((i) => i.id === 'cpa_coding')?.status).toBe('warn');
    expect(summary.functional.missingReceiptsCount).toBe(1);
  });

  it('generates a CPA Binder CSV with balance checks, Part IX split, and deduplicated GL rows', () => {
    const summary = evaluateBooksBalance({
      connectedProviders: ['quickbooks'],
      bankCashBalance: 10000,
      trialBalanceLines: [
        { account_name: 'Cash', debit: 10000, credit: 0 },
        { account_name: 'Net Assets', debit: 0, credit: 10000 },
      ],
      transactions: [
        {
          id: 'qb-1',
          source: 'quickbooks',
          transaction_type: 'expense',
          transaction_date: '2026-11-20',
          amount: -250,
          vendor_name: 'Bay Area, Inc.',
          function_type: 'program',
          program_area: 'Youth Mentoring',
          receipt_url: 'https://files.example/receipt.pdf',
        },
      ],
    });

    const csv = buildCpaBinderCsv(summary, 'Bright Harbor Youth');
    expect(csv).toContain('Bright Harbor Youth');
    expect(csv).toContain('Form 990 Part IX,Program Expenses');
    expect(csv).toContain('"Bay Area, Inc."');
    expect(csv).toContain('https://files.example/receipt.pdf');
  });
});
