import { describe, expect, it } from 'vitest';
import { buildTaxSummary, taxPeriod, type TaxGiftLike } from './taxSummaryModel';

const gift = (over: Partial<TaxGiftLike>): TaxGiftLike => ({
  amount: 100,
  status: 'completed',
  received_date: '2025-03-10',
  created_at: '2025-03-11T12:00:00Z',
  is_noncash: false,
  deductible_amount: 100,
  donor_id: 'd1',
  currency: 'USD',
  ...over,
});
const donations: TaxGiftLike[] = [
  gift({ amount: 250, deductible_amount: 250, donor_id: 'd1', received_date: '2025-01-05' }),
  gift({ amount: 249.99, deductible_amount: 249.99, donor_id: 'd2', received_date: '2025-01-20' }),
  gift({ amount: 80, deductible_amount: 30, donor_id: null, donor_email: 'Pat@Example.org' }),
  gift({ amount: 40, deductible_amount: null, donor_id: null, donor_email: 'pat@example.org' }),
  gift({
    amount: 6000,
    deductible_amount: 6000,
    is_noncash: true,
    noncash_category: 'vehicle',
    donor_id: 'd3',
    received_date: '2025-11-02',
  }),
  gift({
    amount: 700,
    deductible_amount: 700,
    is_noncash: true,
    donor_id: 'd4',
    received_date: null,
    created_at: '2025-12-31T23:59:59Z',
  }),
  gift({ amount: 20, deductible_amount: null, received_date: null, created_at: null }),
  gift({
    amount: 15,
    deductible_amount: 15,
    donor_id: null,
    is_anonymous: true,
    received_date: '2025-06-01',
  }),
  gift({ amount: 999, status: 'refunded' }),
  gift({ amount: 999, received_date: '2024-12-31' }),
  gift({
    amount: 12,
    status: null,
    deductible_amount: null,
    donor_id: 'd5',
    currency: 'CAD',
    received_date: '2025-07-04',
  }),
];

describe('taxPeriod', () => {
  it('is the calendar year, inclusive', () => {
    expect(taxPeriod(2025)).toEqual({ periodStart: '2025-01-01', periodEnd: '2025-12-31' });
  });
});

describe('buildTaxSummary', () => {
  const report = buildTaxSummary({ year: 2025, donations, currency: 'usd' });

  it('counts completed and null-status gifts dated in the year, on received_date first', () => {
    expect(report.giftsReceived).toBe(8);
    expect(report.totalReceived).toBeCloseTo(7346.99, 2);
    expect(report.giftsNotCounted).toBe(2);
    expect(report.months.find((m) => m.key === '2025-12')).toMatchObject({
      gifts: 1,
      total: 700,
    });
    expect(report.months.find((m) => m.key === '2025-03')).toMatchObject({
      gifts: 2,
      total: 120,
      deductible: 70,
    });
  });

  it('falls back to the gift amount when no deductible amount is recorded, and counts the fallbacks', () => {
    expect(report.deductibleFallbacks).toBe(2);
    expect(report.deductibleTotal).toBeCloseTo(7296.99, 2);
  });

  it('splits cash from noncash and reads the two IRS thresholds at exactly the line', () => {
    expect(report.cashGifts).toBe(6);
    expect(report.cashTotal).toBeCloseTo(646.99, 2);
    expect([report.noncashGifts, report.noncashTotal]).toEqual([2, 6700]);
    expect(report.acknowledgment).toEqual({ gifts: 3, total: 6950 });
    expect(report.appraisal).toEqual({ gifts: 1, total: 6000 });
  });

  it('counts distinct donors by id, then email, then name, and leaves the unidentified out', () => {
    expect(report.distinctDonors).toBe(6);
    expect(report.unidentifiedGifts).toBe(1);
  });

  it('leaves an undated gift out of every total and count, and says so', () => {
    expect(report.undatedGifts).toBe(1);
    expect(report.months.reduce((t, m) => t + m.gifts, 0)).toBe(report.giftsReceived);
    expect(report.issues).toEqual([
      '2 gifts carry no recorded deductible amount; the deductible total counts the full gift amount for them.',
      '1 gift carries no received or created date, so it is left out of every total until a date is recorded.',
      '1 gift is anonymous or names no donor; the distinct donor count leaves it out.',
      '1 gift is recorded in a currency other than USD; amounts are summed as recorded, without conversion.',
    ]);
  });

  it('says when a year holds nothing rather than reading as zero', () => {
    const dated = donations.filter((d) => d.received_date || d.created_at);
    const empty = buildTaxSummary({ year: 2023, donations: dated, currency: 'USD' });
    expect(empty.giftsReceived).toBe(0);
    expect(empty.months).toHaveLength(12);
    expect(empty.issues).toEqual(['No completed gifts are recorded for 2023.']);
  });
});
