import { describe, expect, it } from 'vitest';
import {
  NO_BANK_BALANCE,
  boardPackageGaps,
  stagedReportingMonth,
  transactionsInMonth,
  type BoardPackageInputs,
} from './boardPackageGaps';
import { reportingMonth } from './period';

const AUGUST = reportingMonth(2026, 7);

function inputs(over: Partial<BoardPackageInputs> = {}): BoardPackageInputs {
  return {
    transactions: [{ amount: 120, transaction_date: '2026-08-14', transaction_type: 'expense' }],
    donations: [],
    cash: { balance: 5400, asOf: '2026-09-20', currency: 'USD' },
    cashIssue: null,
    ...over,
  };
}

describe('boardPackageGaps', () => {
  it('is empty when the month has a transaction and a bank balance is on record', () => {
    expect(boardPackageGaps(AUGUST, inputs())).toEqual([]);
  });

  it('names a missing bank balance plainly', () => {
    const gaps = boardPackageGaps(
      AUGUST,
      inputs({ cash: { balance: null, asOf: null, currency: null } }),
    );
    expect(gaps).toEqual([NO_BANK_BALANCE]);
  });

  it('carries the cash model reason when a balance cannot be combined', () => {
    const issue = 'Match manual accounts to linked bank accounts before combining balances.';
    const gaps = boardPackageGaps(
      AUGUST,
      inputs({ cash: { balance: null, asOf: null, currency: 'USD' }, cashIssue: issue }),
    );
    expect(gaps).toEqual([issue]);
  });

  it('names a month with no transactions, and does not count other months', () => {
    const july = [{ amount: 50, transaction_date: '2026-07-31', transaction_type: 'expense' }];
    expect(transactionsInMonth(july, AUGUST)).toBe(0);
    expect(boardPackageGaps(AUGUST, inputs({ transactions: july }))).toEqual([
      'No transactions are recorded for August 2026.',
    ]);
  });

  it('does not treat a month without gifts as a gap', () => {
    expect(boardPackageGaps(AUGUST, inputs({ donations: [] }))).toEqual([]);
  });
});

describe('stagedReportingMonth', () => {
  const now = new Date('2026-09-23T12:00:00Z');
  it('returns the Studio month for a completed month it offers', () => {
    expect(stagedReportingMonth('2026-08', now)).toEqual(AUGUST);
  });
  it('refuses the current month and months older than the Studio offers', () => {
    expect(stagedReportingMonth('2026-09', now)).toBeNull();
    expect(stagedReportingMonth('2025-12', now)).toBeNull();
  });
});
