import { describe, it, expect } from 'vitest';
import { aggregateDonorGiving } from './reportsModel';
import { buildLapsed, buildRetention, buildStatements, giftYearsPresent } from './reportsSeries';

/**
 * Six donors chosen to hit every branch of the three definitions:
 *   a  2024, 2025, 2026   retained twice
 *   b  2024, 2025         lapsed in 2026
 *   c  2024               lapsed long ago (SYBUNT but not LYBUNT)
 *   d  2025               lapsed in 2026 (LYBUNT)
 *   e  2026               brand new
 *   f  2024, 2026         reactivated after skipping a year
 */
const ROWS = [
  { id: 'a1', donor_email: 'a@x.com', donor_name: 'Ada', amount: 100, received_date: '2024-03-01' },
  {
    id: 'a2',
    donor_email: 'a@x.com',
    amount: 200,
    received_date: '2025-03-01',
    campaign: 'Spring',
  },
  { id: 'a3', donor_email: 'a@x.com', amount: 300, received_date: '2026-03-01' },
  { id: 'b1', donor_email: 'b@x.com', donor_name: 'Bea', amount: 50, received_date: '2024-06-01' },
  { id: 'b2', donor_email: 'b@x.com', amount: 500, received_date: '2025-06-01' },
  {
    id: 'c1',
    donor_email: 'c@x.com',
    donor_name: 'Cal',
    amount: 1000,
    received_date: '2024-09-01',
  },
  { id: 'd1', donor_email: 'd@x.com', donor_name: 'Dev', amount: 10, received_date: '2025-01-01' },
  { id: 'e1', donor_email: 'e@x.com', donor_name: 'Eli', amount: 20, received_date: '2026-01-15' },
  { id: 'f1', donor_email: 'f@x.com', donor_name: 'Fay', amount: 5, received_date: '2024-02-01' },
  { id: 'f2', donor_email: 'f@x.com', amount: 7, received_date: '2026-02-01' },
];

const DONORS = aggregateDonorGiving(ROWS).donors;

describe('giftYearsPresent', () => {
  it('lists every year with a gift, most recent first', () => {
    expect(giftYearsPresent(DONORS)).toEqual([2026, 2025, 2024]);
  });
});

describe('buildRetention', () => {
  const report = buildRetention(DONORS, 2026);
  const byYear = Object.fromEntries(report.years.map((row) => [row.year, row]));

  it('returns years most recent first', () => {
    expect(report.years.map((row) => row.year)).toEqual([2026, 2025, 2024]);
  });

  it('gives the first year NO rate rather than a zero', () => {
    // A zero would read as "nobody came back"; the truth is there is nothing
    // before this year to come back from.
    expect(byYear[2024].retentionRate).toBeNull();
    expect(byYear[2024].priorYearDonors).toBe(0);
    expect(byYear[2024].newDonors).toBe(4);
    expect(byYear[2024].lapsed).toBe(0);
  });

  it('computes retention as prior-year donors who gave again', () => {
    expect(byYear[2025].priorYearDonors).toBe(4);
    expect(byYear[2025].retained).toBe(2);
    expect(byYear[2025].retentionRate).toBeCloseTo(0.5, 10);
    expect(byYear[2025].lapsed).toBe(2);
    expect(byYear[2025].newDonors).toBe(1);
  });

  it('does not count a reactivated donor as retained', () => {
    // f gave in 2024 and 2026, skipping 2025, so f is neither new in 2026 nor
    // retained from 2025. Only a gave in both 2025 and 2026.
    expect(byYear[2026].retained).toBe(1);
    expect(byYear[2026].newDonors).toBe(1);
    expect(byYear[2026].donors).toBe(3);
  });

  it('reports the sample size as the number of measurable transitions', () => {
    expect(report.transitions).toBe(2);
  });

  it('flags only the year still in progress', () => {
    expect(byYear[2026].partialYear).toBe(true);
    expect(byYear[2025].partialYear).toBe(false);
  });

  it('totals gifts and money per year', () => {
    expect(byYear[2024].donors).toBe(4);
    expect(byYear[2024].gifts).toBe(4);
    expect(byYear[2024].total).toBe(1155);
    expect(report.totalGifts).toBe(ROWS.length);
  });
});

describe('buildLapsed', () => {
  it('LYBUNT is last year only, ranked by lifetime giving', () => {
    const rows = buildLapsed(DONORS, 2026, 'lybunt');
    expect(rows.map((row) => row.name)).toEqual(['Bea', 'Dev']);
    expect(rows[0].lifetimeTotal).toBe(550);
    expect(rows[0].lastGiftYear).toBe(2025);
  });

  it('SYBUNT is any prior year, and CONTAINS LYBUNT', () => {
    const lybunt = buildLapsed(DONORS, 2026, 'lybunt');
    const sybunt = buildLapsed(DONORS, 2026, 'sybunt');
    expect(sybunt.map((row) => row.name)).toEqual(['Cal', 'Bea', 'Dev']);
    lybunt.forEach((row) => {
      expect(sybunt.some((s) => s.key === row.key)).toBe(true);
    });
  });

  it('never lists a donor who has already given this year', () => {
    const sybunt = buildLapsed(DONORS, 2026, 'sybunt');
    expect(sybunt.some((row) => ['Ada', 'Eli', 'Fay'].includes(row.name))).toBe(false);
  });

  it('is empty when every prior donor has given this year', () => {
    const oneDonor = aggregateDonorGiving([
      { id: 'z1', donor_email: 'z@x.com', amount: 5, received_date: '2025-01-01' },
      { id: 'z2', donor_email: 'z@x.com', amount: 5, received_date: '2026-01-01' },
    ]).donors;
    expect(buildLapsed(oneDonor, 2026, 'lybunt')).toEqual([]);
    expect(buildLapsed(oneDonor, 2026, 'sybunt')).toEqual([]);
  });
});

describe('buildStatements', () => {
  const statements = buildStatements(DONORS, 2025);

  it('lists only donors who gave in the chosen year, biggest first', () => {
    expect(statements.map((s) => s.name)).toEqual(['Bea', 'Ada', 'Dev']);
  });

  it('itemizes only that year, so a neighbouring year never leaks in', () => {
    const ada = statements.find((s) => s.name === 'Ada');
    expect(ada?.giftCount).toBe(1);
    expect(ada?.total).toBe(200);
    expect(ada?.gifts.map((g) => g.date)).toEqual(['2025-03-01']);
    expect(ada?.gifts[0].designation).toBe('Spring');
    expect(ada?.firstGift).toBe('2025-03-01');
    expect(ada?.lastGift).toBe('2025-03-01');
  });

  it('reports first and last gift within the year', () => {
    const [first] = buildStatements(
      aggregateDonorGiving([
        { id: 'm1', donor_email: 'm@x.com', amount: 1, received_date: '2025-02-05' },
        { id: 'm2', donor_email: 'm@x.com', amount: 2, received_date: '2025-11-20' },
      ]).donors,
      2025,
    );
    expect(first.firstGift).toBe('2025-02-05');
    expect(first.lastGift).toBe('2025-11-20');
    expect(first.total).toBe(3);
  });

  it('returns nothing for a year with no gifts', () => {
    expect(buildStatements(DONORS, 2023)).toEqual([]);
  });
});
