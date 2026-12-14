import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DonorCardDataProvider } from './DonorCardData';
import {
  DonorPeopleFromCardData,
  DonorPeopleProvider,
  DonorsPageProvider,
  useDonorPeople,
  useDonorsPage,
} from './cardHost';

const hooks = vi.hoisted(() => ({
  donorList: vi.fn(),
  approvals: vi.fn(),
  activity: vi.fn(),
  pledges: vi.fn(),
}));
vi.mock('../../hooks/useDonorList', () => ({ useDonorList: hooks.donorList }));
vi.mock('../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: hooks.approvals,
}));
vi.mock('../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: hooks.activity,
}));
vi.mock('@hooks/usePledges', () => ({ usePledges: hooks.pledges }));

const NOW = new Date('2026-11-09T12:00:00Z');
const ROWS = [{ id: 'g1', donor_name: 'Ada', amount: 100, received_date: '2026-11-05' }];
const ADA = {
  id: 'ada',
  name: 'Ada',
  giftCount: 1,
  totalGiven: 100,
  firstGift: '2026-11-05',
  lastGift: '2026-11-05',
  donationIds: ['g1'],
  sources: ['mindlight'],
  affinity: { riskLevel: 'safe' },
};
const read = { donors: [ADA], loading: false, error: null, contactsTruncated: false };

function People() {
  const { nonprofitId, people } = useDonorPeople();
  return (
    <p>
      {nonprofitId}: {people.thankYousOpen.map((d) => d.name).join(', ')} to thank, {people.error}
    </p>
  );
}

beforeEach(() => {
  hooks.donorList.mockReset().mockReturnValue(read);
  hooks.approvals.mockReturnValue({ items: [], loading: false, error: null });
  hooks.activity.mockReturnValue({ items: [], loading: false, error: null });
  hooks.pledges.mockReturnValue({ pledges: [], loading: false, error: '' });
});

describe('DonorPeopleProvider', () => {
  it('makes one donor list read and folds Today from it', () => {
    render(
      <DonorPeopleProvider nonprofitId="np-1" donations={ROWS} now={NOW}>
        <People />
        <People />
      </DonorPeopleProvider>,
    );
    expect(screen.getAllByText('np-1: Ada to thank,')).toHaveLength(2);
    expect(hooks.donorList).toHaveBeenCalledTimes(1);
    expect(hooks.donorList).toHaveBeenCalledWith('np-1', ROWS);
  });

  it('reads again on retry, after the page refreshes its rows', () => {
    const onRetry = vi.fn();
    hooks.donorList.mockReturnValue({ ...read, donors: [], error: 'timeout' });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <DonorPeopleProvider nonprofitId="np-1" donations={ROWS} now={NOW} onRetry={onRetry}>
        {children}
      </DonorPeopleProvider>
    );
    const { result } = renderHook(() => useDonorPeople(), { wrapper });
    expect(result.current.people.error).toBe('timeout');
    hooks.donorList.mockReturnValue(read);
    act(() => result.current.retry());
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(result.current.people.error).toBeNull();
    expect(result.current.people.thankYousOpen.map((d) => d.name)).toEqual(['Ada']);
  });

});

describe('DonorPeopleFromCardData', () => {
  it("passes on the people the Donors page's provider already folded", () => {
    const retry = vi.fn();
    render(
      <DonorCardDataProvider nonprofitId="np-1" donations={ROWS} now={NOW}>
        <DonorPeopleFromCardData retry={retry}>
          <People />
        </DonorPeopleFromCardData>
      </DonorCardDataProvider>,
    );
    expect(screen.getByText('np-1: Ada to thank,')).toBeInTheDocument();
    expect(hooks.donorList).toHaveBeenCalledTimes(1);
  });
});

describe('useDonorsPage', () => {
  it('has no doors on a page that provides none, and the page doors where it does', () => {
    expect(renderHook(() => useDonorsPage()).result.current).toEqual({
      outreachState: 'drafts',
      cardKeys: new Set(),
    });
    const importGiving = vi.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <DonorsPageProvider
        value={{ importGiving, outreachState: 'waiting', cardKeys: new Set(['today']) }}
      >
        {children}
      </DonorsPageProvider>
    );
    const { result } = renderHook(() => useDonorsPage(), { wrapper });
    expect(result.current.outreachState).toBe('waiting');
    expect(result.current.cardKeys.has('today')).toBe(true);
    result.current.importGiving?.();
    expect(importGiving).toHaveBeenCalledTimes(1);
  });
});
