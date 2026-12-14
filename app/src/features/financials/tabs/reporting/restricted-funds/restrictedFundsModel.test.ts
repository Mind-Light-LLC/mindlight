import { describe, expect, it } from 'vitest';
import {
  buildRestrictedFundsRollforward,
  fiscalPeriods,
  restrictionClass,
  type FundRecord,
} from './restrictedFundsModel';

const period = { key: 'fy2026', label: 'Fiscal year 2026', start: '2026-01-01', end: '2026-12-31' };
const fund = (over: Partial<FundRecord> & { id: string; name: string }): FundRecord => ({
  restrictionType: null,
  netAssetClass: null,
  programId: null,
  purpose: null,
  expiresAt: null,
  balance: 0,
  status: 'active',
  ...over,
});
const funds = [
  fund({
    id: 'f-meals',
    name: 'Meals for Seniors grant',
    restrictionType: 'temporarily',
    programId: 'p1',
    expiresAt: '2026-12-31',
    balance: 15000,
  }),
  fund({
    id: 'f-endow',
    name: 'Founders endowment',
    netAssetClass: 'permanently_restricted',
    purpose: 'Principal held in perpetuity',
    balance: 250000,
  }),
  fund({ id: 'f-gen', name: 'General operating', restrictionType: 'unrestricted', balance: 40000 }),
  fund({ id: 'f-unk', name: 'Gala proceeds', balance: 3000 }),
];
const income = (
  amount: number,
  transaction_date: string | null,
  fund_type: string | null,
  transaction_type = 'income',
) => ({ transaction_type, amount, transaction_date, fund_type });
const transactions = [
  income(5000, '2025-11-02', 'temporarily_restricted'),
  income(20000, '2026-03-04', 'temporarily_restricted'),
  income(10000, '2026-05-01', 'permanently_restricted', 'grant_received'),
  income(7000, '2026-06-01', 'unrestricted'),
  income(900, '2026-06-02', null),
  income(-4000, '2026-06-03', 'temporarily_restricted', 'expense'),
  income(1, null, 'temporarily_restricted'),
];
const donations = [
  { amount: 2500, status: 'completed', created_at: '2026-02-10T12:00:00Z', fund_id: 'f-meals' },
  { amount: 100, status: 'refunded', created_at: '2026-02-11T12:00:00Z', fund_id: 'f-meals' },
  { amount: 400, status: 'completed', created_at: '2026-02-12T12:00:00Z', is_restricted: true },
  { amount: 50, status: 'completed', created_at: '2026-02-13T12:00:00Z', fund_id: 'f-gen' },
  { amount: 75, status: 'completed', created_at: '2026-02-14T12:00:00Z' },
];
const release = (id: string, fundId: string | null, amount: number, releasedOn: string) => ({
  id,
  fundId,
  amount,
  releasedOn,
  satisfiedBy: 'purpose',
  note: null,
});
const releases = [
  release('r0', 'f-meals', 1000, '2025-12-15'),
  release('r1', 'f-meals', 6000, '2026-04-01'),
  release('r2', null, 500, '2026-04-02'),
];

describe('restrictionClass', () => {
  it('reads the ledger words and the donation flag, never the substring "restrict"', () => {
    expect(restrictionClass('temporarily_restricted')).toBe('purpose-or-time');
    expect(restrictionClass('Permanently Restricted')).toBe('perpetual');
    expect(restrictionClass('unrestricted')).toBe('unrestricted');
    expect(restrictionClass(null, true)).toBe('purpose-or-time');
    expect(restrictionClass(null, false)).toBe('unrestricted');
    expect(restrictionClass(null)).toBe('unclassified');
  });
});

describe('fiscalPeriods', () => {
  it('offers the fiscal year to date and the last complete year from the start month', () => {
    const at = new Date('2026-09-17T12:00:00Z');
    expect(fiscalPeriods(7, at)).toEqual([
      {
        key: 'fy2027-to-date',
        label: 'Fiscal year 2027 to date',
        start: '2026-07-01',
        end: '2026-09-17',
      },
      { key: 'fy2026', label: 'Fiscal year 2026', start: '2025-07-01', end: '2026-06-30' },
    ]);
    expect(fiscalPeriods(1, at)[1]).toEqual({
      key: 'fy2025',
      label: 'Fiscal year 2025',
      start: '2025-01-01',
      end: '2025-12-31',
    });
    expect(fiscalPeriods(10, new Date('2026-03-01T12:00:00Z'))[0]).toMatchObject({
      start: '2025-10-01',
      end: '2026-03-01',
    });
    expect(fiscalPeriods(13, at)[0].start).toBe('2026-01-01');
  });
});

describe('buildRestrictedFundsRollforward', () => {
  const report = buildRestrictedFundsRollforward({
    period,
    transactions,
    donations,
    funds,
    releases,
    programNames: { p1: 'Meals' },
  });

  it('rolls each restriction class forward: opening as recorded, additions, releases, closing', () => {
    expect(
      report.classes.map((r) => [r.key, r.opening, r.additions, r.releases, r.closing, r.records]),
    ).toEqual([
      ['purpose-or-time', 4000, 22900, 6500, 20400, 3],
      ['perpetual', 0, 10000, 0, 10000, 1],
      ['unclassified', 0, 975, 0, 975, 2],
    ]);
    expect([
      report.restrictedOpening,
      report.restrictedAdditions,
      report.releases,
      report.restrictedClosing,
    ]).toEqual([4000, 32900, 6500, 30400]);
    expect(report.unclassifiedAdditions).toBe(975);
    expect(report.releaseRecords).toBe(2);
    expect(report.earliestRecord).toBe('2025-11-02');
  });

  it('lists the restricted named funds with purpose, expiry, recorded balance and period activity', () => {
    expect(
      report.funds.map((f) => [
        f.name,
        f.classLabel,
        f.purpose,
        f.expiresAt,
        f.recordedBalance,
        f.additions,
        f.releases,
      ]),
    ).toEqual([
      [
        'Founders endowment',
        'With donor restrictions: perpetual',
        'Principal held in perpetuity',
        null,
        250000,
        0,
        0,
      ],
      [
        'Meals for Seniors grant',
        'With donor restrictions: purpose or time',
        'Meals',
        '2026-12-31',
        15000,
        2500,
        6000,
      ],
      ['Gala proceeds', 'Not classified', 'Purpose not recorded', null, 3000, 0, 0],
    ]);
  });

  it('names what it could not classify and never reads an unreadable release as zero', () => {
    expect(report.issues).toEqual([
      '2 receipts in the period carry no restriction class and sit on the "Not classified" row; the restricted totals exclude them.',
      '1 named fund carries no restriction class in the Funds register: Gala proceeds.',
    ]);
    const empty = buildRestrictedFundsRollforward({
      period,
      transactions: [],
      donations: [],
      funds: [],
      releases: [],
    });
    expect(empty.classes.every((r) => r.opening === 0 && r.closing === 0)).toBe(true);
    expect(empty.issues[0]).toMatch(
      /No releases from restriction are readable.*founder, executive director, owner or admin/,
    );
    expect(empty.issues.at(-1)).toBe(
      'No dated receipts or releases were read for Fiscal year 2026 or before it.',
    );
    const late = buildRestrictedFundsRollforward({
      period,
      transactions: [transactions[1]],
      donations: [],
      funds: [],
      releases: [releases[1]],
    });
    expect(late.issues).toContain(
      'The earliest record read is dated 2026-03-04, after the period starts; the opening balances are what the ledger holds, not an audited carry-forward.',
    );
  });
});
