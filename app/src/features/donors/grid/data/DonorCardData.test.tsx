import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PledgeWithInstallments } from '@api';
import { computeTodayRetention } from '../../tab-phil-read/todayRetention';
import { DonorCardDataProvider, useDonorCardData, type DonorCardData } from './DonorCardData';

const hooks = vi.hoisted(() => ({
  donorList: vi.fn(),
  approvals: vi.fn(),
  activity: vi.fn(),
  pledges: vi.fn(),
}));

// The four reads are the network seam. Every fold above them stays real.
vi.mock('../../hooks/useDonorList', () => ({ useDonorList: hooks.donorList }));
vi.mock('../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: hooks.approvals,
}));
vi.mock('../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: hooks.activity,
}));
vi.mock('@hooks/usePledges', () => ({ usePledges: hooks.pledges }));

const NOW = new Date('2026-11-09T12:00:00Z');

/** Gift rows as the workspace holds them. Ben is thanked; Fay's gift was refunded. */
const ROWS = [
  { id: 'g1', donor_email: 'ada@x.org', donor_name: 'Ada', amount: 100, received_date: '2026-11-05' },
  { id: 'g2', donor_name: 'Ben', amount: 50, received_date: '2026-11-01', thanked_at: '2026-11-02' },
  { id: 'g3', donor_name: 'Cy', amount: 500, received_date: '2025-12-01' },
  { id: 'g4', donor_name: 'Cy', amount: 500, received_date: '2026-03-01' },
  { id: 'g5', donor_name: 'Dee', amount: 600, received_date: '2026-06-01' },
  { id: 'g6', donor_name: 'Dee', amount: 700, received_date: '2026-10-01' },
  { id: 'g7', donor_name: 'Eve', amount: 250, received_date: '2025-05-20' },
  { id: 'g8', donor_name: 'Fay', amount: 80, received_date: '2026-07-08', status: 'refunded' },
];

/** Donors as `useDonorList` returns them, the affinity read pinned off the real clock. */
const donor = (name: string, gifts: string[], totalGiven: number, donationIds: string[]) => ({
  id: name.toLowerCase(),
  name,
  giftCount: gifts.length,
  totalGiven,
  firstGift: gifts[0],
  lastGift: gifts[gifts.length - 1],
  donationIds,
  sources: ['mindlight'],
  affinity: { riskLevel: 'safe' },
});
const DONORS = [
  donor('Ada', ['2026-11-05'], 100, ['g1']),
  donor('Ben', ['2026-11-01'], 50, ['g2']),
  donor('Cy', ['2025-12-01', '2026-03-01'], 1000, ['g3', 'g4']),
  donor('Dee', ['2026-06-01', '2026-10-01'], 1300, ['g5', 'g6']),
  donor('Eve', ['2025-05-20'], 250, ['g7']),
];

const pledge = (id: string, status: string, total: number, received: number, due: string[]) =>
  ({
    id,
    status,
    total_amount: total,
    received_amount: received,
    installments: due.map((date, index) => ({
      due_date: date,
      amount: total / due.length,
      received_amount: index * (total / due.length) < received ? total / due.length : 0,
      status: 'scheduled',
    })),
  }) as unknown as PledgeWithInstallments;
const PLEDGES = [
  pledge('p1', 'active', 1200, 300, ['2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01']),
  pledge('p2', 'active', 500, 0, ['2026-11-15']),
  pledge('p3', 'cancelled', 900, 0, ['2026-09-01']),
];

const seen: { value?: DonorCardData } = {};
function Card() {
  seen.value = useDonorCardData();
  return null;
}

function renderCards(donations: unknown[] = ROWS): DonorCardData {
  delete seen.value;
  render(
    <DonorCardDataProvider nonprofitId="np-1" orgName="Lantern" donations={donations} now={NOW}>
      <Card />
      <Card />
      <Card />
    </DonorCardDataProvider>,
  );
  if (!seen.value) throw new Error('The provider gave no value.');
  return seen.value;
}

const ids = (list: Array<{ id?: unknown }>) => list.map((item) => item.id);

describe('DonorCardDataProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hooks.donorList.mockReturnValue({
      donors: DONORS,
      loading: false,
      error: null,
      contactsTruncated: false,
    });
    hooks.approvals.mockReturnValue({
      items: [{ id: 'w1', kind: 'stewardship' }, { id: 'w2', kind: 'mailer' }],
      loading: false,
      error: null,
    });
    hooks.activity.mockReturnValue({
      items: [
        { id: 'a1', status: 'sent' },
        { id: 'a2', status: 'approved' },
        { id: 'a3', status: 'rejected' },
      ],
      loading: false,
      error: null,
    });
    hooks.pledges.mockReturnValue({ pledges: PLEDGES, loading: false, error: '' });
  });

  it('reads the donor list once, however many cards read the provider', () => {
    renderCards();
    expect(hooks.donorList).toHaveBeenCalledTimes(1);
    expect(hooks.donorList).toHaveBeenCalledWith('np-1', ROWS);
    expect(hooks.approvals).toHaveBeenCalledWith('np-1', null);
    expect(hooks.activity).toHaveBeenCalledWith('np-1');
    expect(hooks.pledges).toHaveBeenCalledWith('np-1');
  });

  it("folds Today's lists the way the Today tab does", () => {
    const { people } = renderCards();
    expect(ids(people.thankYous)).toEqual(['ada', 'ben']);
    expect(ids(people.thankYousOpen)).toEqual(['ada']);
    expect(ids(people.lapsing)).toEqual(['cy']);
    expect(ids(people.rising)).toEqual(['dee']);
    expect(ids(people.newDonors)).toEqual(['ada', 'ben']);
    expect(people).toMatchObject({
      giftsOnRecord: 7,
      cadenceDays: 106,
      lapsingTotal: 1000,
      week: { gifts: 1, amount: 100 },
    });
    expect(people.retention).toEqual(computeTodayRetention(ROWS, 2026));
  });

  it('leaves nobody to thank once every gift is thanked in Mind Light', () => {
    const thanked = ROWS.map((row) => ({ ...row, thanked_at: '2026-11-06T09:00:00Z' }));
    const { people } = renderCards(thanked);
    expect(ids(people.thankYous)).toEqual(['ada', 'ben']);
    expect(people.thankYousOpen).toEqual([]);
  });

  it('holds the gift history as the Reports tab reads it, LYBUNT included', () => {
    const { giving } = renderCards();
    expect(giving.year).toBe(2026);
    expect(giving.set).toMatchObject({ countedGifts: 7, excludedGifts: 1 });
    expect(giving.retention.years[0]).toMatchObject({
      year: 2026,
      donors: 4,
      gifts: 5,
      total: 1950,
      priorYearDonors: 2,
      retained: 1,
      partialYear: true,
    });
    expect(giving.thisYear).toEqual({
      year: 2026,
      amounts: [50, 100, 500, 600, 700],
      average: 390,
      median: 500,
      months: [0, 0, 500, 0, 0, 600, 0, 0, 0, 700, 150, 0],
    });
    expect(giving.lybunt.map((row) => row.name)).toEqual(['Eve']);
  });

  it('passes outreach and pledges through, counting only sends that went out', () => {
    const data = renderCards();
    expect(ids(data.outreach.waiting.items)).toEqual(['w1', 'w2']);
    expect(ids(data.outreach.sent.items)).toEqual(['a1', 'a2']);
    expect(data.pledges).toMatchObject({
      totals: { committed: 1700, received: 300, outstanding: 1400 },
      overdue: 1,
      dueSoon: 1,
      error: null,
      nextDue: { pledgeId: 'p1', dueDate: '2026-11-01', amount: 300, received: 0 },
    });
    expect(data).toMatchObject({ nonprofitId: 'np-1', orgName: 'Lantern', donations: ROWS });
  });
});
