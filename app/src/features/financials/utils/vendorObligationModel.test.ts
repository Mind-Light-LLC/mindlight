import { describe, expect, it } from 'vitest';

import {
  buildVendorObligations,
  DEFAULT_PAPERWORK_REVIEW_THRESHOLD_USD,
  type VendorObligationInput,
} from './vendorObligationModel';

const vendor = (over: Partial<VendorObligationInput> = {}): VendorObligationInput => ({
  id: 'v1',
  name: 'Sunrise Facilities',
  category: 'Facilities',
  w9_status: 'received',
  total_spent: 500_000,
  invoice_count: 4,
  ...over,
});

/** Invoice-backed spend is what makes a figure verified. */
const invoiced = (pairs: Array<[string, number]>) => new Map(pairs);

describe('the threshold is configuration, not a constant', () => {
  it('applies the caller’s threshold and reports which one it used', () => {
    const low = buildVendorObligations([vendor({ total_spent: 100_000 })], {
      thresholdUsd: 600,
      invoicedSpendUsd: invoiced([['v1', 1000]]),
    });
    const high = buildVendorObligations([vendor({ total_spent: 100_000 })], {
      thresholdUsd: 2000,
      invoicedSpendUsd: invoiced([['v1', 1000]]),
    });

    expect(low.thresholdUsd).toBe(600);
    expect(low.obligations[0].state).toBe('ready_for_review');
    // The same vendor, the same money, a different filing year.
    expect(high.thresholdUsd).toBe(2000);
    expect(high.obligations[0].state).toBe('below_threshold');
  });

  it('falls back to the documented default rather than to zero', () => {
    const s = buildVendorObligations([vendor()], { invoicedSpendUsd: invoiced([['v1', 100]]) });
    expect(s.thresholdUsd).toBe(DEFAULT_PAPERWORK_REVIEW_THRESHOLD_USD);
    // A zero threshold would make every vendor owe a 1099.
    expect(s.thresholdUsd).toBeGreaterThan(0);
  });
});

describe('the paperwork queue distinguishes verified and unverified spend', () => {
  it('flags a vendor over the threshold with no W-9 as the urgent case', () => {
    const s = buildVendorObligations(
      [vendor({ w9_status: 'not_requested', total_spent: 528_000 })],
      {
        thresholdUsd: 600,
        invoicedSpendUsd: invoiced([['v1', 5280]]),
      },
    );
    expect(s.obligations[0].state).toBe('w9_missing');
    expect(s.obligations[0].note).toMatch(/request one/i);
  });

  it('separates a W-9 that was asked for from one that was never asked for', () => {
    const s = buildVendorObligations([vendor({ w9_status: 'requested', total_spent: 1_890_000 })], {
      thresholdUsd: 600,
      invoicedSpendUsd: invoiced([['v1', 18900]]),
    });
    expect(s.obligations[0].state).toBe('w9_awaited');
  });

  it('refuses to assert a 1099 on an unverified stored aggregate', () => {
    // A stored total without invoice rows is not evidence.
    const s = buildVendorObligations(
      [vendor({ total_spent: 1_890_000, w9_status: 'not_requested' })],
      {
        thresholdUsd: 600,
      },
    );
    expect(s.obligations[0].state).toBe('unverifiable');
    expect(s.obligations[0].spendVerified).toBe(false);
    expect(s.obligations[0].note).toMatch(/no invoices back it/i);
    expect(s.anyUnverified).toBe(true);
  });

  it('does NOT let an unverified figure under the threshold read as settled', () => {
    // The dangerous direction: quietly calling this `below_threshold` drops a
    // real obligation, because the spend was never measured in the first place.
    const s = buildVendorObligations([vendor({ total_spent: 10_000 })], { thresholdUsd: 600 });
    expect(s.obligations[0].state).toBe('unverifiable');
    expect(s.obligations[0].state).not.toBe('below_threshold');
  });

  it('settles a genuinely small vendor once invoices back it', () => {
    const s = buildVendorObligations([vendor({ total_spent: 10_000 })], {
      thresholdUsd: 600,
      invoicedSpendUsd: invoiced([['v1', 100]]),
    });
    expect(s.obligations[0].state).toBe('below_threshold');
    expect(s.obligations[0].spendVerified).toBe(true);
  });

  it('prefers invoiced spend over the stored aggregate when they disagree', () => {
    const s = buildVendorObligations([vendor({ total_spent: 9_999_900 })], {
      thresholdUsd: 600,
      invoicedSpendUsd: invoiced([['v1', 250]]),
    });
    expect(s.obligations[0].spendUsd).toBe(250);
    expect(s.obligations[0].state).toBe('below_threshold');
  });
});

describe('the list is ordered by what needs a human first', () => {
  it('puts missing paperwork above money already handled', () => {
    const s = buildVendorObligations(
      [
        vendor({ id: 'a', name: 'Filed Co', w9_status: 'received', total_spent: 9_000_000 }),
        vendor({ id: 'b', name: 'Missing Co', w9_status: 'not_requested', total_spent: 70_000 }),
        vendor({ id: 'c', name: 'Awaited Co', w9_status: 'requested', total_spent: 80_000 }),
      ],
      {
        thresholdUsd: 600,
        invoicedSpendUsd: invoiced([
          ['a', 90000],
          ['b', 700],
          ['c', 800],
        ]),
      },
    );
    // Missing beats awaited beats filed, even though "filed" is by far the
    // biggest number on the page.
    expect(s.obligations.map((o) => o.name)).toEqual(['Missing Co', 'Awaited Co', 'Filed Co']);
  });

  it('breaks ties by money at stake', () => {
    const s = buildVendorObligations(
      [
        vendor({ id: 'a', name: 'Small', w9_status: 'not_requested', total_spent: 70_000 }),
        vendor({ id: 'b', name: 'Large', w9_status: 'not_requested', total_spent: 4_000_000 }),
      ],
      {
        thresholdUsd: 600,
        invoicedSpendUsd: invoiced([
          ['a', 700],
          ['b', 40000],
        ]),
      },
    );
    expect(s.obligations.map((o) => o.name)).toEqual(['Large', 'Small']);
  });

  it('keeps an inactive vendor, which still owes last year’s 1099', () => {
    const s = buildVendorObligations([vendor({ is_active: false, total_spent: 500_000 })], {
      thresholdUsd: 600,
      invoicedSpendUsd: invoiced([['v1', 5000]]),
    });
    expect(s.obligations).toHaveLength(1);
  });
});

describe('edges', () => {
  it('converts the unverified persisted cents without treating them as evidence', () => {
    const result = buildVendorObligations([vendor({ total_spent: 12_345 })]);
    expect(result.obligations[0].spendUsd).toBe(123.45);
    expect(result.obligations[0].spendVerified).toBe(false);
  });

  it.each([NaN, Infinity, -1, 1.234, Number.MAX_SAFE_INTEGER])(
    'withholds invalid invoice-backed amounts: %s',
    (amount) => {
      const result = buildVendorObligations([vendor()], {
        invoicedSpendUsd: invoiced([['v1', amount]]),
      });
      expect(result.obligations[0].spendUsd).toBeNull();
      expect(result.obligations[0].spendVerified).toBe(false);
      expect(result.obligations[0].state).toBe('unverifiable');
    },
  );

  it('does not turn a missing stored amount into a known zero', () => {
    const result = buildVendorObligations([vendor({ total_spent: null })]);
    expect(result.obligations[0].spendUsd).toBeNull();
  });

  it('does not infer filing eligibility from amount and W-9 alone', () => {
    const result = buildVendorObligations([vendor()], {
      invoicedSpendUsd: invoiced([['v1', 1000]]),
    });
    expect(result.obligations[0].note).not.toMatch(/is owed|ready to file/i);
    expect(result.obligations[0].note).toMatch(/review/i);
  });

  it('reads an unrecognised w9_status as unknown rather than guessing received', () => {
    const s = buildVendorObligations([vendor({ w9_status: 'n/a', total_spent: 500_000 })], {
      thresholdUsd: 600,
      invoicedSpendUsd: invoiced([['v1', 5000]]),
    });
    expect(s.obligations[0].w9).toBe('unknown');
    // Unknown paperwork over the threshold is treated as missing, not as filed.
    expect(s.obligations[0].state).toBe('w9_missing');
  });

  it('drops a row that can be neither named nor keyed', () => {
    const s = buildVendorObligations([{ id: null, name: null }], { thresholdUsd: 600 });
    expect(s.obligations).toHaveLength(0);
  });

  it('counts by state for the header strip', () => {
    const s = buildVendorObligations(
      [
        vendor({ id: 'a', w9_status: 'not_requested', total_spent: 70_000 }),
        vendor({ id: 'b', w9_status: 'received', total_spent: 70_000 }),
      ],
      {
        thresholdUsd: 600,
        invoicedSpendUsd: invoiced([
          ['a', 700],
          ['b', 700],
        ]),
      },
    );
    expect(s.counts.w9_missing).toBe(1);
    expect(s.counts.ready_for_review).toBe(1);
    expect(s.counts.unverifiable).toBe(0);
  });

  it('is empty, not broken, with no vendors', () => {
    const s = buildVendorObligations([], { thresholdUsd: 600 });
    expect(s.obligations).toHaveLength(0);
    expect(s.anyUnverified).toBe(false);
  });
});
