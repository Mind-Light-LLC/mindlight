import { describe, expect, it } from 'vitest';
import {
  buildVendorSlices,
  VENDOR_OTHER_HUE,
  VENDOR_SLICE_HUES,
  type VendorInvoiceLike,
} from './vendorSpendModel';

const vendor = (name: string, total_spent = 0, category = 'Services') => ({
  id: name,
  name,
  category,
  total_spent,
  invoice_count: 77,
});

const invoice = (vendor_id: string, amount: number, status = 'paid'): VendorInvoiceLike => ({
  vendor_id,
  amount,
  status,
});

describe('buildVendorSlices', () => {
  it('cannot turn the unverified $134,470 stored total into a donut', () => {
    const result = buildVendorSlices([vendor('Legacy vendor', 13_447_000)], []);

    expect(result.slices).toEqual([]);
    expect(result.totalUsd).toBe(0);
    expect(result.unverifiedVendors).toEqual([
      { key: 'Legacy vendor', label: 'Legacy vendor', amountUsd: 134470 },
    ]);
  });

  it('sums paid invoice cents once and never uses stored spend or invoice counts', () => {
    const result = buildVendorSlices(
      [vendor('A', 99_999_999), vendor('Unpaid only', 50_000)],
      [
        invoice('A', 12_345),
        invoice('A', 5_678),
        invoice('A', 300_000, 'approved'),
        invoice('A', 400_000, 'pending'),
        invoice('A', 500_000, 'draft'),
        invoice('Unpaid only', 50_000, 'pending'),
      ],
    );

    expect(result.totalUsd).toBe(180.23);
    expect(result.slices).toEqual([
      expect.objectContaining({ key: 'A', amountUsd: 180.23, invoiceCount: 2, pct: 100 }),
    ]);
    expect(result.unverifiedVendors).toEqual([
      { key: 'Unpaid only', label: 'Unpaid only', amountUsd: 500 },
    ]);
  });

  it('names the top five paid vendors and folds the tail into a neutral slice', () => {
    const amounts = [18600, 14250, 8940, 4320, 2860, 3200, 2230];
    const names = ['Riverside', 'Gusto', 'Sysco', 'Hartford', 'Adobe', 'Staples', 'Zoom'];
    const { slices, totalUsd } = buildVendorSlices(
      names.map((name) => vendor(name)),
      amounts.map((amount, index) => invoice(names[index], amount * 100)),
    );

    expect(totalUsd).toBe(54400);
    expect(slices).toHaveLength(6);
    expect(slices.slice(0, 5).map((slice) => slice.color)).toEqual([...VENDOR_SLICE_HUES]);
    expect(slices[4].label).toBe('Staples');
    expect(slices[5]).toMatchObject({
      label: 'Everything else',
      isOther: true,
      isNeutral: true,
      color: VENDOR_OTHER_HUE,
      amountUsd: 5090,
      category: '2 vendors',
      invoiceCount: null,
    });
    expect(slices.reduce((sum, slice) => sum + slice.pct, 0)).toBeCloseTo(100, 5);
  });

  it('does not manufacture spend from invalid, nonpositive or unassigned invoices', () => {
    const { slices, totalUsd } = buildVendorSlices(
      [vendor('A')],
      [
        invoice('A', 0),
        invoice('A', -100),
        invoice('A', Number.NaN),
        invoice('A', Number.POSITIVE_INFINITY),
        invoice('A', 10.5),
        invoice('', 10_000),
      ],
    );

    expect(slices).toEqual([]);
    expect(totalUsd).toBe(0);
  });

  it('keeps paid invoices when vendor metadata is absent', () => {
    const { slices, totalUsd } = buildVendorSlices([], [invoice('missing', 250)]);

    expect(totalUsd).toBe(2.5);
    expect(slices[0]).toMatchObject({ key: 'missing', label: 'Unnamed vendor', invoiceCount: 1 });
  });

  it('adds the chart total in cents before converting to dollars', () => {
    const { totalUsd } = buildVendorSlices([], [invoice('A', 10), invoice('B', 20)]);
    expect(totalUsd).toBe(0.3);
  });

  it('uses theme-aware CSS variables for ranked vendor slices and the fold bucket', () => {
    expect(VENDOR_SLICE_HUES).toEqual([
      'var(--ml-finance-series-1)',
      'var(--ml-finance-series-2)',
      'var(--ml-finance-series-3)',
      'var(--ml-finance-series-4)',
      'var(--ml-finance-series-5)',
    ]);
    expect(VENDOR_OTHER_HUE).toContain('var(--ml-color-text-muted');
    expect(VENDOR_OTHER_HUE).not.toMatch(/^#[0-9a-f]{3,8}$/i);
  });

  it('has no slices or unverified figures when both sources are empty', () => {
    expect(buildVendorSlices([], [])).toEqual({ slices: [], totalUsd: 0, unverifiedVendors: [] });
  });
});
