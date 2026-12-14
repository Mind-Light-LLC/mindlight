import { describe, expect, it } from 'vitest';
import { aggregateDonorGiving } from '../../../donor-reports/reportsModel';
import { buildLapsed, buildRetention } from '../../../donor-reports/reportsSeries';
import type { CardGiving } from '../../data/DonorCardData';
import {
  buildGiftSizeTiers,
  buildYtdGiftLedger,
  defaultGiftBandIndex,
  filterYtdGiftLedger,
  summarizeYtdGiving,
} from './givingLedgerModel';

function sampleGiving(): CardGiving {
  const set = aggregateDonorGiving([
    { id: 'g1', donor_name: 'Ada', amount: 80, received_date: '2026-03-04', campaign: 'Spring' },
    { id: 'g2', donor_name: 'Ada', amount: 1500, received_date: '2026-11-02', fund: 'Youth' },
    {
      id: 'g3',
      donor_name: 'Ben',
      donor_email: 'ben@x.org',
      amount: 450,
      received_date: '2026-07-15',
    },
    { id: 'g4', donor_name: 'Cy', amount: 600, received_date: '2025-05-10' },
  ]);
  return {
    year: 2026,
    set,
    retention: buildRetention(set.donors, 2026),
    thisYear: {
      year: 2026,
      amounts: [80, 450, 1500],
      average: 2030 / 3,
      median: 450,
      months: [0, 0, 80, 0, 0, 0, 450, 0, 0, 0, 1500, 0],
    },
    lybunt: buildLapsed(set.donors, 2026, 'lybunt'),
  };
}

describe('givingLedgerModel', () => {
  it('builds chronological YTD ledger newest-first and enriches contact email from directory', () => {
    const ledger = buildYtdGiftLedger(sampleGiving(), [
      { id: 'c-ada', name: 'Ada', email: 'ada@directory.org', giftCount: 2, totalGiven: 1580 },
    ]);
    expect(ledger.map((r) => r.id)).toEqual(['g2', 'g3', 'g1']);
    expect(ledger[0].donorEmail).toBe('ada@directory.org');
    expect(ledger[0].donorId).toBe('c-ada');
    expect(ledger[0].donorYtdTotal).toBe(1580);

    expect(filterYtdGiftLedger(ledger, '', 'major').map((r) => r.id)).toEqual(['g2']);
    expect(filterYtdGiftLedger(ledger, '', 'multiple').map((r) => r.id)).toEqual(['g2', 'g1']);
    expect(filterYtdGiftLedger(ledger, 'spring', 'all').map((r) => r.id)).toEqual(['g1']);
  });

  it('summarizes YTD giving and partitions gift size tiers matching giftSizes cut points', () => {
    const giving = sampleGiving();
    const summary = summarizeYtdGiving(giving, new Date(2026, 10, 9));
    expect(summary.raised).toBe(2030);
    expect(summary.donorCount).toBe(2);
    expect(summary.giftCount).toBe(3);
    expect(summary.comparisonText).toContain('Up 238% vs 2025 YTD');

    const tiers = buildGiftSizeTiers(giving);
    expect(tiers.map((t) => [t.label, t.giftCount, t.totalAmount])).toEqual([
      ['$1,000 and up', 1, 1500],
      ['$100 to $999', 1, 450],
      ['Under $100', 1, 80],
    ]);
    expect(defaultGiftBandIndex(tiers)).toBe(2);
  });
});
