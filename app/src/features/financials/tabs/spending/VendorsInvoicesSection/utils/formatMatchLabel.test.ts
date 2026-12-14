import { describe, expect, it } from 'vitest';
import { extractAccountMask, formatMatchPaidLabel } from './formatMatchLabel';
import { buildVendorMatchHistory } from './buildMatchHistory';

describe('extractAccountMask', () => {
  it('masks Chase with last four', () => {
    expect(extractAccountMask('Chase Checking ••••1234')).toContain('Chase');
    expect(extractAccountMask('Chase Checking (...1234)')).toMatch(/•••• 1234/);
  });

  it('falls back when no last four', () => {
    expect(extractAccountMask('Bank of America')).toMatch(/Bank/i);
  });
});

describe('formatMatchPaidLabel', () => {
  it('builds paid via label with date', () => {
    const label = formatMatchPaidLabel({
      accountName: 'Chase Checking 1234',
      matchedAt: '2026-03-02T15:00:00.000Z',
    });
    expect(label).toMatch(/^paid via /);
    expect(label).toMatch(/3\/2|3\/1/); // TZ-safe month/day
  });
});

describe('buildVendorMatchHistory', () => {
  it('keeps only matches for the vendor invoices', () => {
    const history = buildVendorMatchHistory(
      'v1',
      [
        { id: 'inv-1', vendor_id: 'v1', status: 'paid' },
        { id: 'inv-2', vendor_id: 'v2', status: 'paid' },
      ],
      [
        {
          id: 't1',
          matched_vendor_invoice_id: 'inv-1',
          match_kind: 'vendor_invoice',
          account_name: 'Chase 9999',
          matched_at: '2026-03-02T12:00:00.000Z',
          amount: 5000,
        },
        {
          id: 't2',
          matched_vendor_invoice_id: 'inv-2',
          match_kind: 'vendor_invoice',
          account_name: 'Chase 9999',
          matched_at: '2026-03-02T12:00:00.000Z',
        },
      ],
    );
    expect(history).toHaveLength(1);
    expect(history[0].invoiceId).toBe('inv-1');
    expect(history[0].label).toMatch(/paid via/);
  });
});
