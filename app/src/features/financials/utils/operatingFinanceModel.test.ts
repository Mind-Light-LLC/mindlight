import { describe, expect, it } from 'vitest';
import {
  classifyAttributionNeeds,
  deriveOperatingFinancePosture,
  hasLedgerConnectors,
  resolveFinancialsDeferredIds,
  selectNeedsAttentionTransactions,
} from './operatingFinanceModel';

describe('hasLedgerConnectors', () => {
  it('is true when either Plaid or QuickBooks is connected', () => {
    expect(hasLedgerConnectors({ plaidConnected: true })).toBe(true);
    expect(hasLedgerConnectors({ quickbooksConnected: true })).toBe(true);
    expect(hasLedgerConnectors({})).toBe(false);
  });
});

describe('deriveOperatingFinancePosture', () => {
  it('connecting a ledger IS the opt-in: enabled follows connectors alone', () => {
    expect(
      deriveOperatingFinancePosture({
        plaidConnected: true,
        optedIn: true,
      }).enabled,
    ).toBe(true);
    // The browser-local opt-in used to re-lock Spending on every new device
    // even with live connectors; it no longer gates anything.
    expect(
      deriveOperatingFinancePosture({
        plaidConnected: true,
        optedIn: false,
      }).enabled,
    ).toBe(true);
    expect(
      deriveOperatingFinancePosture({
        plaidConnected: false,
        quickbooksConnected: false,
        optedIn: true,
      }).enabled,
    ).toBe(false);
  });
});

describe('resolveFinancialsDeferredIds', () => {
  it('unlocks funds when operating finance is enabled', () => {
    expect(resolveFinancialsDeferredIds(['funds', 'goals'], true)).toEqual(['goals']);
    expect(resolveFinancialsDeferredIds(['funds', 'goals'], false)).toEqual(['funds', 'goals']);
  });
});

describe('classifyAttributionNeeds', () => {
  it('flags expenses missing program or category', () => {
    expect(
      classifyAttributionNeeds({
        transaction_type: 'expense',
        program_id: null,
        category: null,
      }).needsAttention,
    ).toBe(true);
    expect(
      classifyAttributionNeeds({
        transaction_type: 'expense',
        program_id: 'p1',
        category: 'rent',
      }).needsAttention,
    ).toBe(false);
    expect(
      classifyAttributionNeeds({
        transaction_type: 'income',
        program_id: null,
        category: null,
      }).needsAttention,
    ).toBe(false);
  });

  it('clears Inbox when matched even without program or category', () => {
    expect(
      classifyAttributionNeeds({
        transaction_type: 'expense',
        program_id: null,
        category: null,
        match_kind: 'vendor_invoice',
        matched_vendor_invoice_id: 'inv-1',
      }).needsAttention,
    ).toBe(false);
    expect(
      classifyAttributionNeeds({
        transaction_type: 'expense',
        program_id: null,
        category: null,
        match_kind: 'payroll_period',
        matched_payroll_period_start: '2026-07-01',
      }).needsAttention,
    ).toBe(false);
  });
});

describe('selectNeedsAttentionTransactions', () => {
  it('prefers connector sources', () => {
    const rows = selectNeedsAttentionTransactions([
      { id: '1', transaction_type: 'expense', source: 'manual' },
      { id: '2', transaction_type: 'expense', source: 'plaid' },
    ]);
    expect(rows.map((r) => r.id)).toEqual(['2', '1']);
  });
});
