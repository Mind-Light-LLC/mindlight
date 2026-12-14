import { describe, expect, it } from 'vitest';
import {
  buildDonorRelationsReport,
  countsAsGift,
  donorKey,
  giftDay,
  taxYears,
  type DonorGiftLike,
} from './donorRelationsModel';

const gift = (over: Partial<DonorGiftLike>): DonorGiftLike => ({
  donor_name: null,
  donor_email: null,
  donor_id: null,
  is_anonymous: null,
  amount: 0,
  status: 'completed',
  received_date: null,
  created_at: null,
  is_noncash: false,
  ...over,
});
const donations: DonorGiftLike[] = [
  gift({ donor_id: 'd1', donor_name: 'Ana Rivera', amount: 500, received_date: '2026-03-01' }),
  gift({
    donor_id: 'd1',
    donor_name: 'Ana Rivera',
    donor_email: 'ana@example.org',
    amount: 250,
    received_date: '2026-09-15',
    is_noncash: true,
  }),
  gift({ donor_id: 'd1', donor_name: 'Ana Rivera', amount: 100, received_date: '2025-06-01' }),
  gift({
    donor_email: 'Bo@Example.org',
    donor_name: 'Bo Chen',
    amount: 1200,
    created_at: '2026-01-05T10:00:00Z',
  }),
  gift({ donor_email: 'bo@example.org', donor_name: '', amount: 300, received_date: '2026-02-05' }),
  gift({ donor_name: ' Cy Diaz ', amount: 40, received_date: '2026-04-04' }),
  gift({ donor_name: 'Cy Diaz', amount: 60, received_date: '2026-05-05', status: null }),
  gift({ donor_name: 'Dee Evans', amount: 900, received_date: '2026-07-07', status: 'refunded' }),
  gift({ is_anonymous: true, donor_name: 'Eli Fox', amount: 75, received_date: '2026-08-08' }),
  gift({ amount: 25, received_date: '2026-08-09' }),
  gift({ donor_email: 'fay@example.org', amount: 10, received_date: '2026-10-10' }),
  gift({ donor_name: 'Gus Hale', amount: 999 }),
  gift({ donor_name: 'Hal Ito', amount: 5, received_date: '2024-12-31' }),
];

describe('countsAsGift, giftDay, donorKey', () => {
  it('counts completed or unset statuses, reads the received date first, keys by id then email then name', () => {
    expect(countsAsGift(gift({ status: 'completed' }))).toBe(true);
    expect(countsAsGift(gift({ status: null }))).toBe(true);
    expect(countsAsGift(gift({ status: 'refunded' }))).toBe(false);
    expect(giftDay(gift({ received_date: '2026-03-01', created_at: '2026-01-01T00:00:00Z' }))).toBe(
      '2026-03-01',
    );
    expect(giftDay(gift({ created_at: '2026-01-05T10:00:00Z' }))).toBe('2026-01-05');
    expect(giftDay(gift({}))).toBeNull();
    expect(donorKey(gift({ donor_id: 'd1', donor_email: 'x@y.z', donor_name: 'X' }))).toBe('id:d1');
    expect(donorKey(gift({ donor_email: ' Bo@Example.org ', donor_name: 'Bo' }))).toBe(
      'email:bo@example.org',
    );
    expect(donorKey(gift({ donor_name: ' Cy Diaz ' }))).toBe('name:Cy Diaz');
    expect(donorKey(gift({ is_anonymous: true, donor_name: 'Eli' }))).toBe('anonymous');
    expect(donorKey(gift({}))).toBe('anonymous');
  });
});

describe('taxYears', () => {
  it('offers the last five calendar years, the current one first, as inclusive days', () => {
    const years = taxYears(new Date('2026-09-22T12:00:00Z'));
    expect(years.map((y) => y.key)).toEqual(['2026', '2025', '2024', '2023', '2022']);
    expect(years[0]).toEqual({
      key: '2026',
      label: '2026',
      year: 2026,
      start: '2026-01-01',
      end: '2026-12-31',
    });
  });
});

describe('buildDonorRelationsReport', () => {
  const report = buildDonorRelationsReport({ year: 2026, donations });

  it('groups the year by donor, sorted by total, with gift count, first and last gift and noncash', () => {
    expect(
      report.donors.map((d) => [d.name, d.gifts, d.firstGift, d.lastGift, d.total, d.noncash]),
    ).toEqual([
      ['Bo Chen', 2, '2026-01-05', '2026-02-05', 1500, 0],
      ['Ana Rivera', 2, '2026-03-01', '2026-09-15', 750, 250],
      ['Anonymous', 2, '2026-08-08', '2026-08-09', 100, 0],
      ['Cy Diaz', 2, '2026-04-04', '2026-05-05', 100, 0],
      ['Name not recorded', 1, '2026-10-10', '2026-10-10', 10, 0],
    ]);
    expect(report.donors.find((d) => d.name === 'Anonymous')?.anonymous).toBe(true);
  });

  it('computes the headline figures and classifies first-time and returning donors across every row', () => {
    expect(report.donorCount).toBe(5);
    expect(report.giftCount).toBe(9);
    expect(report.totalReceived).toBe(2460);
    expect(report.averageGift).toBeCloseTo(2460 / 9);
    expect(report.firstTimeDonors).toBe(3);
    expect(report.returningDonors).toBe(1);
    expect(report.rowsRead).toBe(donations.length);
  });

  it('names the undated and unnamed gifts as gaps and never puts an email on a row', () => {
    expect(report.undatedGifts).toBe(1);
    expect(report.unnamedGifts).toBe(3);
    expect(report.issues).toEqual([
      '1 gift carries neither a received date nor a created date and could not be placed in a year; the figures leave it out.',
      '3 gifts in 2026 carry no donor name; the "Anonymous" and "Name not recorded" rows hold them.',
    ]);
    expect(JSON.stringify(report.donors)).not.toContain('@');
    const empty = buildDonorRelationsReport({ year: 2023, donations });
    expect(empty.donors).toEqual([]);
    expect(empty.averageGift).toBe(0);
    expect(empty.issues[0]).toBe('No gifts were recorded for 2023.');
  });
});
