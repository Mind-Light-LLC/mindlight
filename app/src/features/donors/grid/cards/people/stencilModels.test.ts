import { describe, expect, it } from 'vitest';
import type { PledgeWithInstallments } from '@api';
import type { StencilView } from '@features/widgets';
import type { CardGiving, CardPledges, CardRead, DonorPeople } from '../../data/DonorCardData';
import { NONE_NEW, type SavedSegmentSummary } from './faces';
import {
  commitmentsChartModel,
  directoryRosterModel,
  newDonorsActionsModel,
  pledgeMonthColumns,
  segmentsFigureModel,
} from './stencilModels';

const VIEW_WIDE: StencilView = {
  size: { colSpan: 2, rowSpan: 1 },
  sizeClass: 'wide',
  visibility: 'full',
};
const VIEW_SUMMARY: StencilView = { ...VIEW_WIDE, visibility: 'summary' };

const makePledges = (overrides: Partial<CardPledges> = {}): CardPledges => ({
  items: [],
  loading: false,
  error: null,
  totals: { committed: 0, received: 0, outstanding: 0 },
  overdue: 0,
  dueSoon: 0,
  nextDue: null,
  ...overrides,
});

const makePeople = (overrides: Partial<DonorPeople> = {}): DonorPeople => ({
  donors: [],
  loading: false,
  error: null,
  contactsTruncated: false,
  giftsOnRecord: 0,
  cadenceDays: 90,
  thankYous: [],
  thankYousOpen: [],
  lapsing: [],
  lapsingTotal: 0,
  rising: [],
  newDonors: [],
  week: { gifts: 0, amount: 0 },
  retention: { rate: null, year: null },
  ...overrides,
});

const makeGiving = (donorCount = 2): CardGiving => ({
  year: 2026,
  set: {
    donors: Array.from({ length: donorCount }, (_, at) => ({
      key: `d-${at}`,
      name: `Donor ${at}`,
      email: '',
      lifetimeTotal: 100,
      years: [2026],
      gifts: [],
    })),
    countedGifts: donorCount,
    excludedGifts: 0,
  },
  retention: { years: [], overallRate: null },
  thisYear: { year: 2026, amounts: [100], average: 100, median: 100, months: Array(12).fill(0) },
  lybunt: [],
});

describe('people stencilModels', () => {
  it('buckets open pledge installments into 12 monthly columns and hides donor name on summary', () => {
    const pledges = makePledges({
      items: [
        {
          id: 'p1',
          donor_name: 'Ada Lovelace',
          total_amount: 700,
          received_amount: 100,
          status: 'active',
          installments: [
            {
              id: 'i1',
              sequence_number: 1,
              due_date: '2026-11-15',
              amount: 300,
              received_amount: 100,
              status: 'scheduled',
            },
            {
              id: 'i2',
              sequence_number: 2,
              due_date: '2026-12-15',
              amount: 400,
              received_amount: 0,
              status: 'scheduled',
            },
          ],
        } as unknown as PledgeWithInstallments,
      ],
      totals: { committed: 700, received: 100, outstanding: 600 },
      overdue: 1,
      nextDue: { pledgeId: 'p1', dueDate: '2026-11-15', amount: 300, received: 100 },
    });
    const now = new Date('2026-11-10T12:00:00Z');
    const cols = pledgeMonthColumns(pledges, now);
    expect(cols).toHaveLength(12);
    expect(cols[0].values).toEqual([200]);
    expect(cols[1].values).toEqual([400]);

    const full = commitmentsChartModel(pledges, now, VIEW_WIDE);
    expect(full.headline).toEqual({ display: '$600', unit: 'owed', zero: false });
    expect(full.line).toMatch(/Ada Lovelace/);
    expect(full.zeroLine).toBe('No pledge payments due in the next 12 months.');

    const summary = commitmentsChartModel(pledges, now, VIEW_SUMMARY);
    expect(summary.line).toBe('still owed, with 1 pledge overdue');
  });

  it('builds directoryRosterModel with status counts and summary-safe member withholding', () => {
    const people = makePeople({
      giftsOnRecord: 2,
      donors: [
        { id: '1', name: 'Ada', giftCount: 2, totalGiven: 500 },
        { id: '2', name: 'Bo', giftCount: 0, totalGiven: 0 },
      ],
    });
    const full = directoryRosterModel(people, VIEW_WIDE);
    expect(full.total).toBe(2);
    expect(full.unit).toBe('people in your directory');
    expect(full.members).toHaveLength(2);
    expect(full.byStatus).toEqual([
      { label: 'active', tone: 'ok', count: 1 },
      { label: 'no gifts', tone: 'quiet', count: 1 },
    ]);
    const summary = directoryRosterModel(people, VIEW_SUMMARY);
    expect(summary.members).toEqual([]);
    expect(summary.byStatus).toEqual(full.byStatus);
  });

  it('builds segmentsFigureModel and newDonorsActionsModel safely across full and summary views', () => {
    const saved: CardRead<SavedSegmentSummary> = {
      items: [{ id: 's1', name: 'Major', count: 4 }],
      loading: false,
      error: null,
    };
    const fig = segmentsFigureModel(saved, makeGiving(3), VIEW_WIDE);
    expect(fig.value).toEqual({ display: '1', zero: false });
    expect(fig.status).toEqual({ label: '3 givers to filter', tone: 'quiet' });
    expect(fig.line).toBe('saved segment, plus 8 built-in presets');

    const people = makePeople({
      giftsOnRecord: 1,
      newDonors: [{ id: 'n1', name: 'Ada', giftCount: 1, totalGiven: 150 }],
    });
    const fullActions = newDonorsActionsModel(people, VIEW_WIDE);
    expect(fullActions.total).toBe(1);
    expect(fullActions.items).toHaveLength(1);
    expect(newDonorsActionsModel(people, VIEW_SUMMARY).items).toEqual([]);
    expect(newDonorsActionsModel(makePeople({ giftsOnRecord: 1 }), VIEW_WIDE).zeroLine).toBe(
      NONE_NEW,
    );
  });
});
