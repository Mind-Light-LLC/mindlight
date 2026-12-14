import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SIDE_PORTAL_EVENT } from '@features/phil';
import {
  FINANCE_GREEN_HEX,
  buildVendorPaymentEmailDraft,
  buildVendorSpendMemoDraft,
  filterSpendingExpenses,
  fmtDollars,
  fmtMinorCents,
  openFinanceSidePortalDraft,
  parseDollarsToCents,
} from './spendingWorkbenchesModel';

describe('spendingWorkbenchesModel', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('formats dollars and minor cents accurately and parses dollar strings to cents', () => {
    expect(fmtDollars(1250)).toBe('$1,250');
    expect(fmtDollars(-42.5)).toBe('-$42.50');
    expect(fmtMinorCents(420000, 'USD')).toBe('$4,200');
    expect(fmtMinorCents(12050, 'CAD')).toBe('CAD 120.50');
    expect(parseDollarsToCents('128.50')).toBe(12850);
    expect(parseDollarsToCents('bad')).toBeNull();
  });

  it('filters expenses across All, Uncategorized, Program, and Operations and builds memos/emails', () => {
    const txns = [
      {
        id: 't1',
        amount: 85,
        transaction_type: 'expense' as const,
        vendor_name: 'USPS',
        transaction_date: '2026-11-01',
        nonprofit_id: 'org-1',
      },
      {
        id: 't2',
        amount: 640,
        transaction_type: 'expense' as const,
        vendor_name: 'Sysco',
        program_area: 'Meals',
        category: 'Food',
        transaction_date: '2026-11-02',
        nonprofit_id: 'org-1',
      },
      {
        id: 't3',
        amount: 220,
        transaction_type: 'expense' as const,
        vendor_name: 'Gusto',
        category: 'Admin',
        function_type: 'management',
        transaction_date: '2026-11-03',
        nonprofit_id: 'org-1',
      },
    ];
    expect(filterSpendingExpenses(txns, 'all')).toHaveLength(3);
    expect(filterSpendingExpenses(txns, 'uncategorized').map((t) => t.id)).toEqual(['t1']);
    expect(filterSpendingExpenses(txns, 'program').map((t) => t.id)).toEqual(['t2']);
    expect(filterSpendingExpenses(txns, 'operations').map((t) => t.id)).toEqual(['t3']);

    const memo = buildVendorSpendMemoDraft(txns, 'Harbor Aid');
    expect(memo).toMatchObject({
      kind: 'donor_brief',
      artifactKind: 'board-memo',
      domainLabel: 'Finances',
      accentHex: FINANCE_GREEN_HEX,
    });

    const billDraft = buildVendorPaymentEmailDraft(
      {
        id: 'b1',
        status: 'paid',
        amount: 250000,
        currency: 'USD',
        invoice_number: 'INV-99',
        vendors: { name: 'PG&E' },
      },
      'ACH-4401',
      'Harbor Aid',
    );
    expect(billDraft).toMatchObject({
      kind: 'stewardship_note',
      artifactKind: 'workspace-draft',
      domainLabel: 'Finances',
      accentHex: FINANCE_GREEN_HEX,
    });

    const closePopup = vi.fn();
    const events: unknown[] = [];
    const onEvent = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener(OPEN_SIDE_PORTAL_EVENT, onEvent);
    openFinanceSidePortalDraft(billDraft, closePopup);
    expect(closePopup).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
    window.removeEventListener(OPEN_SIDE_PORTAL_EVENT, onEvent);
  });
});
