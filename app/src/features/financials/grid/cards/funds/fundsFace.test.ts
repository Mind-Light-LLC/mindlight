import { describe, expect, it } from 'vitest';
import { NO_STARTING_AMOUNT, buildFundsFace, buildSpendDownFace } from './fundsFace';
import { restrictedFunds, spendByFlag } from './fundsFace';
import type { FundsFaceInput } from './fundsFace';

/** Monday November 9, 2026, local time. */
const NOW = new Date(2026, 10, 9, 15, 30);
const FUNDS: FundsFaceInput['funds'] = [
  { id: 'f1', name: 'Operating', type: 'unrestricted', balance: 190200, expires_at: '2026-12-31' },
  { id: 'f2', name: 'Endowment', type: 'permanently', balance: 50000 },
  { id: 'f3', name: 'Hernandez', type: 'temporarily', balance: 41800, expires_at: '2027-06-30' },
  {
    id: 'f4',
    name: 'Housing',
    type: 'temporarily',
    balance: 3600,
    expires_at: '2026-11-30T00:00Z',
  },
];
type State = FundsFaceInput['readiness']['state'];
const input = (funds = FUNDS, state: State = 'ready'): FundsFaceInput => ({
  readiness: { state, retry: async () => undefined },
  funds,
});
const fund = (id: string, expires_at: string | null, balance = 1000) => {
  return { id, name: `Fund ${id}`, type: 'temporarily', balance, expires_at };
};

describe('buildFundsFace', () => {
  it('sums what is set aside, orders soonest spend-by date first, and never emits missing-amount prose on the face', () => {
    const face = buildFundsFace(input(), 'tall', NOW);
    expect(face).toMatchObject({
      state: 'ready',
      setAside: 95400,
      split: null,
      hidden: 0,
      missing: null,
    });
    expect([face.line, face.flag]).toEqual(['in 3 restricted funds', '1 fund to spend in 21 days']);
    expect(NO_STARTING_AMOUNT).toContain('Starting amounts are not recorded');
    expect(face.rows.map((row) => [row.name, row.left, row.days, row.note])).toEqual([
      ['Housing', 3600, 21, 'Spend by November 30'],
      ['Hernandez', 41800, 233, 'Spend by June 30, 2027'],
      ['Endowment', 50000, null, 'Restricted permanently'],
    ]);
  });

  it('summarizes hidden funds in the header subtitle instead of adding an overflowing footer row', () => {
    const sixRestricted = [
      fund('1', '2026-12-31', 40000),
      fund('2', '2026-12-31', 35000),
      fund('3', '2026-12-31', 30000),
      fund('4', '2026-12-31', 25000),
      fund('5', '2026-12-31', 20000),
      fund('6', '2026-12-31', 15000),
    ];
    const tall = buildFundsFace(input(sixRestricted), 'tall', NOW);
    expect(tall.rows).toHaveLength(3);
    expect(tall.hidden).toBe(3);
    expect(tall.line).toBe('in 6 restricted funds · top 3 shown');
    expect(tall.flag).toBeNull();
    expect(tall.missing).toBeNull();

    const small = buildFundsFace(input(sixRestricted), '1x1', NOW);
    expect(small).toMatchObject({
      rows: [],
      hidden: 0,
      line: 'in 6 restricted funds',
      missing: null,
    });

    const wide = buildFundsFace(input(), 'wide', NOW);
    expect(wide).toMatchObject({
      hidden: 1,
      line: 'in 3 restricted funds · top 2 shown',
      missing: null,
    });

    expect(buildFundsFace(input(), 'large', NOW).split).toEqual({ free: 190200, setAside: 95400 });
    const free = buildFundsFace(input(FUNDS.slice(0, 1)), 'tall', NOW);
    expect(free).toMatchObject({ setAside: 0, rows: [], flag: null, missing: null });
    expect(free.line).toBe('Every recorded fund is free to spend.');
  });

  it('tells a failed read and a load apart from an empty register', () => {
    const failed = buildFundsFace(input(FUNDS, 'error'), 'tall', NOW);
    expect(failed).toMatchObject({ state: 'error', setAside: null, rows: [] });
    expect(buildFundsFace(input(FUNDS, 'loading'), 'tall', NOW).state).toBe('loading');
    expect(buildFundsFace(input([]), 'tall', NOW)).toMatchObject({
      state: 'empty',
      line: 'No funds are recorded yet, so nothing shows as set aside.',
    });
  });
});

describe('buildSpendDownFace', () => {
  it('adds what is left in restricted funds with a spend-by date, and flags the nearest', () => {
    const face = buildSpendDownFace(input(), NOW);
    expect([face.state, face.left, face.line, face.flag]).toEqual([
      'ready',
      45400,
      'in 2 funds with a spend-by date',
      '1 fund to spend in 21 days',
    ]);
    const spent = buildSpendDownFace(input(FUNDS.map((row) => ({ ...row, balance: 0 }))), NOW);
    expect(spent).toMatchObject({
      left: 0,
      line: 'Every fund with a spend-by date is spent down.',
    });
  });

  it('says plainly when no restricted fund carries a date, and keeps a failed read apart', () => {
    const undated = buildSpendDownFace(input(FUNDS.slice(0, 2)), NOW);
    expect(undated).toMatchObject({ state: 'empty', left: null });
    expect(undated.line).toBe('No restricted fund has a spend-by date recorded.');
    expect(buildSpendDownFace(input(FUNDS, 'error'), NOW)).toMatchObject({
      state: 'error',
      left: null,
    });
    expect(buildSpendDownFace(input(FUNDS, 'loading'), NOW).state).toBe('loading');
  });
});

describe('spend-by dates and fiscal-year-end urgency threshold', () => {
  it('words a date that has passed, today, tomorrow, and a fund with no date', () => {
    const dates = ['2026-10-01', '2026-11-09', '2026-11-10', null];
    const lines = restrictedFunds(
      dates.map((date, i) => fund(String(i), date)),
      NOW,
    );
    expect(lines.map((line) => [line.days, line.note])).toEqual([
      [-39, 'Spend-by date was October 1'],
      [0, 'Spend by November 9, today'],
      [1, 'Spend by November 10, tomorrow'],
      [null, 'No spend-by date recorded'],
    ]);
  });

  it('flags past-due funds always, off-cycle deadlines within 30 days, and Dec 31 fiscal year-ends only within 14 days', () => {
    const flagAt = (dates: (string | null)[], at = NOW, balance = 1000) =>
      spendByFlag(
        restrictedFunds(
          dates.map((date, i) => fund(String(i), date, balance)),
          at,
        ),
      );

    expect(flagAt(['2026-10-01', '2026-11-12'])).toBe('1 fund is past its spend-by date');
    expect(flagAt(['2026-10-01', '2026-09-01'])).toBe('2 funds are past their spend-by date');
    expect(flagAt(['2026-11-12', '2026-11-30'])).toBe('2 funds to spend within 30 days');
    expect(flagAt(['2026-11-09'])).toBe('1 fund to spend today');
    expect(flagAt(['2026-11-10'])).toBe('1 fund to spend by tomorrow');
    expect(flagAt(['2026-12-24', null])).toBeNull();
    expect(flagAt(['2026-10-01'], NOW, 0)).toBeNull();

    const sixFyEnd = Array.from({ length: 6 }, () => '2026-12-31');
    expect(flagAt(sixFyEnd, new Date(2026, 11, 1, 12, 0))).toBeNull();
    expect(flagAt(sixFyEnd, new Date(2026, 11, 20, 12, 0))).toBe('6 funds to spend within 14 days');
    expect(flagAt(sixFyEnd, new Date(2027, 0, 5, 12, 0))).toBe(
      '6 funds are past their spend-by date',
    );
  });
});
