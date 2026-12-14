import { describe, it, expect } from 'vitest';
import {
  aggregateDonorGiving,
  anyCents,
  donorKeyOf,
  formatGiftDate,
  formatMoney,
  formatMoneyExact,
  giftDateOf,
  giftYearOf,
  toCsv,
} from './reportsModel';

describe('giftDateOf', () => {
  it('prefers received_date, because created_at is the import timestamp', () => {
    expect(giftDateOf({ received_date: '2025-03-04', created_at: '2026-08-01T00:00:00Z' })).toBe(
      '2025-03-04',
    );
  });

  it('falls back to created_at only when received_date is missing', () => {
    expect(giftDateOf({ created_at: '2026-08-01T00:00:00Z' })).toBe('2026-08-01T00:00:00Z');
    expect(giftDateOf({ received_date: null, created_at: null })).toBeNull();
  });

  it('tolerates a row that is not an object', () => {
    expect(giftDateOf(null)).toBeNull();
    expect(giftDateOf('nope')).toBeNull();
  });
});

describe('giftYearOf', () => {
  it('reads the year off the string, so a bare date never slips a year', () => {
    // `new Date('2025-01-01').getFullYear()` is 2024 west of UTC. This is the
    // whole reason the year is parsed as text.
    expect(giftYearOf('2025-01-01')).toBe(2025);
    expect(giftYearOf('2026-12-31T23:30:00+00:00')).toBe(2026);
  });

  it('returns null for a missing or unparseable date', () => {
    expect(giftYearOf(null)).toBeNull();
    expect(giftYearOf('sometime')).toBeNull();
  });
});

describe('formatGiftDate', () => {
  it('formats from the date parts, not through Date', () => {
    expect(formatGiftDate('2025-01-01')).toBe('Jan 1, 2025');
    expect(formatGiftDate('2024-11-22T08:00:00Z')).toBe('Nov 22, 2024');
  });

  it('says so when there is no date rather than inventing one', () => {
    expect(formatGiftDate(null)).toBe('Date not recorded');
    expect(formatGiftDate('2025-13-01')).toBe('Date not recorded');
  });
});

describe('formatMoney', () => {
  it('renders whole dollars with separators', () => {
    expect(formatMoney(48575)).toBe('$48,575');
    expect(formatMoney(0)).toBe('$0');
  });
});

describe('formatMoneyExact and anyCents', () => {
  it('keeps the cents a statement has to add up to', () => {
    expect(formatMoneyExact(10.5)).toBe('$10.50');
    expect(formatMoneyExact(1234.56)).toBe('$1,234.56');
    expect(formatMoneyExact(0)).toBe('$0.00');
  });

  it('detects a fractional dollar anywhere in a set of amounts', () => {
    // Two $10.50 gifts under whole-dollar rounding print as $11 and $11 over a
    // total of $21. This is the check that switches the statement to cents.
    expect(anyCents([10.5, 10.5])).toBe(true);
    expect(anyCents([100, 25, 0])).toBe(false);
    expect(anyCents([])).toBe(false);
  });
});

describe('donorKeyOf', () => {
  it('uses normalized email first', () => {
    expect(donorKeyOf({ donor_email: '  Ada@Example.COM ', donor_name: 'Ada L' })).toBe(
      'ada@example.com',
    );
  });

  it('falls back to the normalized name, then to anonymous', () => {
    expect(donorKeyOf({ donor_name: ' Ada Lovelace ' })).toBe('name:ada lovelace');
    expect(donorKeyOf({})).toBe('anonymous');
  });
});

describe('aggregateDonorGiving', () => {
  const rows = [
    {
      id: 'g1',
      donor_email: 'ada@x.com',
      donor_name: 'Ada',
      amount: '100',
      received_date: '2024-05-01',
    },
    {
      id: 'g2',
      donor_email: 'ADA@X.com',
      amount: 50,
      received_date: '2025-06-01',
      campaign: 'Spring',
    },
    { id: 'g3', donor_name: 'Grace', amount: 25, received_date: '2026-02-01', fund: 'General' },
  ];

  it('merges a donor across case variants of the same email', () => {
    const { donors } = aggregateDonorGiving(rows);
    const ada = donors.find((d) => d.key === 'ada@x.com');
    expect(ada?.giftCount).toBe(2);
    expect(ada?.lifetimeTotal).toBe(150);
    expect([...(ada?.years ?? [])].sort()).toEqual([2024, 2025]);
    expect(ada?.firstGift).toBe('2024-05-01');
    expect(ada?.lastGift).toBe('2025-06-01');
  });

  it('takes the designation from campaign, else fund', () => {
    const { donors } = aggregateDonorGiving(rows);
    expect(donors.find((d) => d.key === 'ada@x.com')?.gifts[1].designation).toBe('Spring');
    expect(donors.find((d) => d.key === 'name:grace')?.gifts[0].designation).toBe('General');
  });

  it('populates email and donorId from either donor_email or email fields on gift rows', () => {
    const { donors } = aggregateDonorGiving([
      {
        id: 'e1',
        email: 'Elena@Example.org',
        donor_name: 'Elena',
        donor_id: 'contact-9',
        amount: 250,
        received_date: '2025-09-12',
      },
    ]);
    expect(donors).toHaveLength(1);
    expect(donors[0].key).toBe('elena@example.org');
    expect(donors[0].email).toBe('Elena@Example.org');
    expect(donors[0].donorId).toBe('contact-9');
  });

  it('excludes refunded and failed rows and reports how many', () => {
    const { donors, excludedGifts, countedGifts } = aggregateDonorGiving([
      ...rows,
      {
        id: 'g4',
        donor_email: 'ada@x.com',
        amount: 500,
        status: 'refunded',
        received_date: '2026-01-01',
      },
      {
        id: 'g5',
        donor_email: 'ada@x.com',
        amount: 500,
        status: 'failed',
        received_date: '2026-01-02',
      },
    ]);
    expect(excludedGifts).toBe(2);
    expect(countedGifts).toBe(3);
    expect(donors.find((d) => d.key === 'ada@x.com')?.lifetimeTotal).toBe(150);
  });

  it('counts a row whose status is unfamiliar or absent', () => {
    const { countedGifts, excludedGifts } = aggregateDonorGiving([
      { id: 'g6', amount: 10, status: 'completed', received_date: '2025-01-01' },
      { id: 'g7', amount: 10, received_date: '2025-01-02' },
      { id: 'g8', amount: 10, status: 'settled_offline', received_date: '2025-01-03' },
    ]);
    expect(countedGifts).toBe(3);
    expect(excludedGifts).toBe(0);
  });

  it('handles an empty or junk input without throwing', () => {
    expect(aggregateDonorGiving([]).donors).toEqual([]);
    expect(aggregateDonorGiving([null, undefined, 7]).countedGifts).toBe(3);
  });
});

describe('toCsv', () => {
  it('quotes every field and doubles embedded quotes', () => {
    expect(toCsv(['A', 'B'], [['x,y', 'she said "hi"']])).toBe('"A","B"\n"x,y","she said ""hi"""');
  });

  it('neutralizes values a spreadsheet would run as a formula', () => {
    expect(toCsv(['A'], [['=1+1']])).toBe('"A"\n"\'=1+1"');
    expect(toCsv(['A'], [['@SUM(1)']])).toBe('"A"\n"\'@SUM(1)"');
  });

  it('leaves a negative number alone, because that is a real value', () => {
    expect(toCsv(['A'], [['-25.00']])).toBe('"A"\n"-25.00"');
  });

  it('renders null and undefined as empty cells', () => {
    expect(toCsv(['A', 'B'], [[null, undefined]])).toBe('"A","B"\n"",""');
  });
});
