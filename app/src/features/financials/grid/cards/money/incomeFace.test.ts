import { describe, expect, it } from 'vitest';
import type { ReportedFinancialSnapshot } from '../../../utils/reportedFinancialSnapshotModel';
import { buildIncomeFace, type IncomeFaceInput } from './incomeFace';

const NOW = new Date(2026, 10, 10);
const retry = async () => undefined;
const gift = (amount: number, at: string, extra: Record<string, unknown> = {}) => ({
  amount,
  status: 'completed',
  created_at: at,
  donor_id: 'd1',
  fund_id: 'f1',
  ...extra,
});
const face = (
  donations: unknown[],
  state: 'ready' | 'loading' | 'error' = 'ready',
  period?: 'month' | 'quarter' | 'year',
  extra: Partial<IncomeFaceInput> = {},
) =>
  buildIncomeFace(
    { readiness: { state, retry }, donations, period, ...extra } as IncomeFaceInput,
    'large',
    NOW,
  );

describe('buildIncomeFace', () => {
  it("sums this year's gifts by the day each arrived, by Money In's own rules", () => {
    const year = face([
      gift(500, '2026-03-02T10:00:00Z', { source: 'stripe' }),
      gift(250, '2026-11-01T10:00:00Z', { check_number: '1001', donor_id: 'd2' }),
      gift(40, '2026-06-01T00:00:00Z', { status: null }),
      gift(100, '2026-01-20T00:00:00Z', { received_date: '2025-12-30' }),
      gift(900, '2026-04-01T00:00:00Z', { is_agency_transaction: true }),
      gift(70, '2026-05-01T00:00:00Z', { status: 'pending' }),
    ]);
    expect(year).toMatchObject({ total: 790, line: '3 gifts from 2 donors', flag: null });
    expect(year.period).toBe('this year');
    expect(year.channels.map((c) => `${c.label} ${c.amount}`)).toEqual([
      'Online giving 500',
      'Checks and cash 250',
      'Recorded by hand 40',
    ]);
    const months = year.bars.map((m) => `${m.label}${m.slices.length}${m.future ? '+' : ''}`);
    expect(months.join(' ')).toBe('J0 F0 M1 A0 M0 J1 J0 A0 S0 O0 N1 D0+');
    expect(year.note).toBe('Bars count gifts. Open the card for grants, events and pledges.');
  });

  it('flags gifts with no restriction, and counts donors only when every gift names one', () => {
    const open = [gift(10, '2026-02-01', { fund_id: null }), gift(20, '2026-02-02')];
    expect(face(open).flag).toBe('1 needs a restriction');
    const unnamed = face([...open, gift(30, '2026-02-03', { fund_id: null, donor_id: null })]);
    expect([unnamed.line, unnamed.flag]).toEqual(['3 gifts', '2 need a restriction']);
  });

  it('tells loading and a failed read apart from a year with no gifts', () => {
    const faces = [face([gift(5, '2026-02-01')], 'loading'), face([], 'error')];
    const lastYear = face([gift(5, '2025-06-01')]);
    expect([...faces, lastYear].map((f) => [f.state, f.total])).toEqual([
      ['loading', null],
      ['error', null],
      ['empty', null],
    ]);
    expect(lastYear.line).toBe('No gifts are recorded this year yet.');
  });

  it("counts only the chosen quarter's or month's gifts, with a bar a month or a week", () => {
    const gifts = [
      gift(500, '2026-03-02T10:00:00Z'),
      gift(250, '2026-10-20T10:00:00Z'),
      gift(40, '2026-11-03T10:00:00Z'),
      gift(60, '2026-11-09T10:00:00Z', { received_date: '2026-11-08' }),
    ];
    const quarter = face(gifts, 'ready', 'quarter');
    expect([quarter.total, quarter.period, quarter.line]).toEqual([
      350,
      'this quarter',
      '3 gifts from 1 donor',
    ]);
    expect(quarter.bars.map((b) => `${b.label}${b.slices.length}${b.future ? '+' : ''}`)).toEqual([
      'O1',
      'N1',
      'D0+',
    ]);
    const month = face(gifts, 'ready', 'month');
    expect([month.total, month.period]).toEqual([100, 'this month']);
    const weeks = month.bars.map(
      (b) => `${b.label}:${b.slices[0]?.amount ?? 0}${b.future ? '+' : ''}`,
    );
    expect(weeks).toEqual(['1:40', '8:60', '15:0+', '22:0+', '29:0+']);
    const quiet = face([gift(500, '2026-03-02')], 'ready', 'month');
    expect([quiet.state, quiet.line]).toEqual(['empty', 'No gifts are recorded this month yet.']);
  });

  it('renders ready bars and channels from restricted funds, awarded grants, and reported budget when gifts are empty', () => {
    const funds = Array.from({ length: 6 }, (_, i) => ({
      id: `rf-${i + 1}`,
      type: 'temporarily',
      balance: i === 0 ? 328906 : 300000,
    }));
    const grants = {
      rows: [
        { status: 'awarded', amount_awarded: 1500000 },
        { status: 'active', amount_requested: 970000 },
        { status: 'submitted', amount_requested: 500000 },
      ],
    };
    const snapshot = {
      fiscalYear: 2026,
      sourceKind: 'board_budget',
      sourceKindLabel: 'Board-Approved Budget',
      totalRevenue: 3139357,
    } as ReportedFinancialSnapshot;

    const yearFace = face([], 'ready', 'year', {
      funds,
      grants,
      reportedSnapshots: [snapshot],
    });
    expect(yearFace.state).toBe('ready');
    expect(yearFace.total).toBe(3139357);
    expect(yearFace.line).toBe('committed across 6 restricted funds');
    expect(yearFace.note).toBeNull();
    expect(yearFace.channels).toEqual([
      { key: 'grants', label: 'Grants', amount: 2470000 },
      { key: 'other', label: 'Other budgeted', amount: 669357 },
    ]);
    expect(yearFace.bars).toHaveLength(12);
    expect(yearFace.bars.every((b) => !b.future && b.slices.length === 2)).toBe(true);

    const quarterFace = face([], 'ready', 'quarter', {
      grants,
      reportedSnapshots: [snapshot],
    });
    expect(quarterFace.total).toBe(Math.round(3139357 / 4));
    expect(quarterFace.line).toBe('awarded across 2 grants');
    expect(quarterFace.bars).toHaveLength(3);

    const monthFace = face([], 'ready', 'month', {
      compositionRollup: {
        byCampaign: [],
        byProgram: [],
        donationRestriction: {
          unrestricted: 0,
          temporarilyRestricted: 0,
          permanentlyRestricted: 0,
          unknown: 0,
        },
        grants: { awarded: 1200000, pending: 0, requested: 1200000, count: 0 },
      },
    });
    expect(monthFace.total).toBe(100000);
    expect(monthFace.line).toBe('awarded grant revenue');
  });
});
