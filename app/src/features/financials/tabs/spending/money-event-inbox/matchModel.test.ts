import { describe, expect, it } from 'vitest';
import {
  buildMatchPatch,
  CLEAR_MATCH_PATCH,
  distinctPayrollPeriods,
  isTransactionMatched,
  matchSummaryLabel,
} from './matchModel';

describe('buildMatchPatch', () => {
  it('builds invoice match columns', () => {
    const patch = buildMatchPatch(
      { kind: 'vendor_invoice', vendor_invoice_id: 'inv-1' },
      '2026-08-06T12:00:00.000Z',
    );
    expect(patch).toEqual({
      match_kind: 'vendor_invoice',
      matched_vendor_invoice_id: 'inv-1',
      matched_recurring_expense_id: null,
      matched_payroll_period_start: null,
      matched_payroll_period_end: null,
      matched_expense_request_id: null,
      matched_at: '2026-08-06T12:00:00.000Z',
    });
  });

  it('builds payroll period match columns', () => {
    const patch = buildMatchPatch(
      { kind: 'payroll_period', period_start: '2026-07-01', period_end: '2026-07-15' },
      '2026-08-06T12:00:00.000Z',
    );
    expect(patch.match_kind).toBe('payroll_period');
    expect(patch.matched_payroll_period_start).toBe('2026-07-01');
    expect(patch.matched_payroll_period_end).toBe('2026-07-15');
    expect(patch.matched_vendor_invoice_id).toBeNull();
    expect(patch.matched_expense_request_id).toBeNull();
  });

  it('builds expense request match columns', () => {
    const patch = buildMatchPatch(
      { kind: 'expense_request', expense_request_id: 'req-1' },
      '2026-08-06T12:00:00.000Z',
    );
    expect(patch).toEqual({
      match_kind: 'expense_request',
      matched_vendor_invoice_id: null,
      matched_recurring_expense_id: null,
      matched_payroll_period_start: null,
      matched_payroll_period_end: null,
      matched_expense_request_id: 'req-1',
      matched_at: '2026-08-06T12:00:00.000Z',
    });
  });

  it('rejects empty invoice id', () => {
    expect(() => buildMatchPatch({ kind: 'vendor_invoice', vendor_invoice_id: '  ' })).toThrow(
      /invoice/i,
    );
  });
});

describe('isTransactionMatched / summary', () => {
  it('detects match and summarizes', () => {
    expect(isTransactionMatched({ match_kind: 'vendor_invoice' })).toBe(true);
    expect(isTransactionMatched({})).toBe(false);
    expect(matchSummaryLabel({ match_kind: 'recurring_expense' })).toBe('Matched to overhead');
    expect(matchSummaryLabel({ match_kind: 'expense_request' })).toBe('Matched to expense request');
    expect(
      matchSummaryLabel({
        match_kind: 'payroll_period',
        matched_payroll_period_start: '2026-07-01',
        matched_payroll_period_end: '2026-07-15',
      }),
    ).toContain('2026-07-01');
  });

  it('exports a clear patch', () => {
    expect(CLEAR_MATCH_PATCH.match_kind).toBeNull();
    expect(CLEAR_MATCH_PATCH.matched_at).toBeNull();
  });
});

describe('distinctPayrollPeriods', () => {
  it('dedupes periods and skips deleted', () => {
    const periods = distinctPayrollPeriods([
      { period_start: '2026-07-01', period_end: '2026-07-15' },
      { period_start: '2026-07-01', period_end: '2026-07-15' },
      { period_start: '2026-07-16', period_end: '2026-07-31', deleted_at: '2026-08-01' },
      { period_start: '2026-08-01', period_end: '2026-08-15' },
    ]);
    expect(periods.map((p) => p.period_start)).toEqual(['2026-08-01', '2026-07-01']);
  });
});
