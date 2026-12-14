import { describe, expect, it } from 'vitest';
import type { PledgeWithInstallments } from '@api';
import { formatDay } from '../../../donor-pledges/pledgeModel';
import type { CardGiving, CardPledges, CardRead, DonorPeople } from '../../data/DonorCardData';
import {
  NONE_NEW,
  PRESET_COUNT,
  RECURRING_NOTE,
  SHORT_CONTACTS,
  WAITING_ON_YOU,
  commitmentsFace,
  directoryFace,
  newDonorsFace,
  segmentsFace,
  type SavedSegmentSummary,
} from './faces';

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

const makeGiving = (countedGifts = 2, donorCount = 2): CardGiving => ({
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
    countedGifts,
    excludedGifts: 0,
  },
  retention: { years: [], overallRate: null },
  thisYear: { year: 2026, amounts: [100], average: 100, median: 100, months: Array(12).fill(0) },
  lybunt: [],
});

const pledgeRow = (id: string, donorName: string): PledgeWithInstallments =>
  ({
    id,
    donor_name: donorName,
    total_amount: 1200,
    received_amount: 400,
    status: 'active',
    installments: [],
  }) as unknown as PledgeWithInstallments;

describe('commitmentsFace', () => {
  it('separates loading, error, and empty states without inventing zeroes', () => {
    expect(commitmentsFace(makePledges({ loading: true }), '1x1').state).toBe('loading');
    expect(commitmentsFace(makePledges({ error: 'network' }), '1x1').state).toBe('error');
    expect(commitmentsFace(makePledges(), '1x1')).toMatchObject({
      state: 'empty',
      value: null,
      line: 'No pledges are recorded yet.',
    });
  });

  it('draws owed money, overdue flag, next payment due, and recurring note on wide', () => {
    const pledges = makePledges({
      items: [pledgeRow('p1', 'Ada Lovelace')],
      totals: { committed: 1200, received: 400, outstanding: 800 },
      overdue: 1,
      dueSoon: 2,
      nextDue: { pledgeId: 'p1', dueDate: '2026-11-15', amount: 400, received: 100 },
    });
    expect(commitmentsFace(pledges, '1x1')).toMatchObject({
      state: 'ready',
      value: 800,
      format: 'money',
      line: 'still owed, with 1 pledge overdue',
      flag: WAITING_ON_YOU,
      stats: [],
      rows: [],
      notes: [],
    });

    const wide = commitmentsFace(pledges, 'wide');
    expect(wide.stats).toEqual([
      { value: 1200, format: 'money', label: 'promised' },
      { value: 400, format: 'money', label: 'received' },
      { value: 1, format: 'count', label: 'overdue' },
      { value: 2, format: 'count', label: 'due soon' },
    ]);
    expect(wide.rows).toEqual([
      { id: 'p1', title: 'Ada Lovelace', detail: `$300 due ${formatDay('2026-11-15')}` },
    ]);
    expect(wide.notes).toEqual([RECURRING_NOTE]);
  });

  it('describes fulfilled, closed, and due-soon pledges honestly', () => {
    const items = [pledgeRow('p1', 'Ada')];
    const lineFor = (committed: number, received: number, dueSoon = 0) =>
      commitmentsFace(
        makePledges({
          items,
          totals: { committed, received, outstanding: committed - received },
          dueSoon,
        }),
        '1x1',
      );
    expect(lineFor(1000, 1000)).toMatchObject({
      value: 0,
      line: 'all $1,000 promised has come in',
      flag: null,
    });
    expect(lineFor(0, 0).line).toBe('still owed; every recorded pledge is closed');
    expect(lineFor(500, 0, 1)).toMatchObject({
      line: 'still owed, with 1 due within 14 days',
      flag: null,
    });
  });
});

describe('directoryFace', () => {
  it('handles loading, error, empty, contacts-only, and truncated reads', () => {
    expect(directoryFace(makePeople({ loading: true }), '1x1').state).toBe('loading');
    expect(directoryFace(makePeople({ error: 'timeout' }), '1x1').state).toBe('error');
    expect(directoryFace(makePeople(), '1x1').state).toBe('empty');
    expect(
      directoryFace(
        makePeople({ donors: [{ id: 'c1', name: 'Bo', giftCount: 0, totalGiven: 0 }] }),
        '1x1',
      ),
    ).toMatchObject({ value: 1, line: 'contact on file, with no gifts recorded yet' });

    const five = Array.from({ length: 5 }, (_, at) => ({
      id: `d${at}`,
      name: `Donor ${at}`,
      giftCount: 1,
      totalGiven: (at + 1) * 100,
    }));
    const tall = directoryFace(
      makePeople({ donors: five, giftsOnRecord: 5, contactsTruncated: true }),
      'tall',
    );
    expect(tall.caveat).toBe(SHORT_CONTACTS);
    expect(tall.rows.map((r) => r.title)).toEqual(['Donor 4', 'Donor 3', 'Donor 2', 'Donor 1']);
    expect(tall.hidden).toBe(1);
    expect(tall.notes).toHaveLength(1);
  });
});

describe('segmentsFace', () => {
  const emptyRead: CardRead<SavedSegmentSummary> = { items: [], loading: false, error: null };

  it('handles loading, error, empty, and saved segments with hidden counts', () => {
    expect(segmentsFace({ ...emptyRead, loading: true }, makeGiving(), '1x1').state).toBe(
      'loading',
    );
    expect(segmentsFace({ ...emptyRead, error: 'boom' }, makeGiving(), '1x1').state).toBe('error');
    expect(segmentsFace(emptyRead, makeGiving(0, 0), '1x1').state).toBe('empty');
    expect(segmentsFace(emptyRead, makeGiving(3, 2), 'wide')).toMatchObject({
      state: 'ready',
      value: 0,
      line: `saved segments, with ${PRESET_COUNT} built-in presets ready`,
      notes: ['Save a filter in the pop-up to pin it above your directory.'],
    });

    const four: CardRead<SavedSegmentSummary> = {
      items: [
        { id: 's1', name: 'Major', count: 12 },
        { id: 's2', name: 'Bay Area', count: null },
        { id: 's3', name: 'Board', count: 7 },
        { id: 's4', name: 'Monthly', count: 4 },
      ],
      loading: false,
      error: null,
    };
    const wide = segmentsFace(four, makeGiving(10, 8), 'wide');
    expect(wide.value).toBe(4);
    expect(wide.rows).toEqual([
      { id: 's1', title: 'Major', detail: '12 at save' },
      { id: 's2', title: 'Bay Area', detail: null },
      { id: 's3', title: 'Board', detail: '7 at save' },
    ]);
    expect(wide.hidden).toBe(1);
  });
});

describe('newDonorsFace', () => {
  it('counts first-time givers in the last 45 days and lists them on tall or large', () => {
    expect(newDonorsFace(makePeople({ loading: true }), '1x1').state).toBe('loading');
    expect(newDonorsFace(makePeople({ error: 'offline' }), '1x1').state).toBe('error');
    expect(newDonorsFace(makePeople(), '1x1').state).toBe('empty');
    expect(
      newDonorsFace(
        makePeople({ donors: [{ id: 'd1', name: 'Cy', giftCount: 1 }], giftsOnRecord: 1 }),
        '1x1',
      ),
    ).toMatchObject({ state: 'ready', value: 0, line: NONE_NEW, flag: null });

    const givers = Array.from({ length: 5 }, (_, at) => ({
      id: `n${at}`,
      name: `New ${at}`,
      giftCount: 1,
      totalGiven: 200,
      daysSinceLastGift: 5,
      readiness: null,
    }));
    const large = newDonorsFace(
      makePeople({ donors: givers, giftsOnRecord: 5, newDonors: givers }),
      'large',
    );
    expect(large).toMatchObject({
      state: 'ready',
      value: 5,
      line: 'first-time givers in the last 45 days',
      flag: WAITING_ON_YOU,
      stats: [{ value: 1000, format: 'money', label: 'given in first gifts' }],
      hidden: 1,
    });
    expect(large.rows).toHaveLength(4);
  });
});
