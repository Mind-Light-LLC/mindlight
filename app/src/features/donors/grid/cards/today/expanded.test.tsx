import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../../data/cardHost';
import { lapsedCard, todayCard } from './cards';
import { useLapsedExpanded, useTodayExpanded } from './expanded';

vi.mock('../../../hooks/useDonorList', () => ({
  useDonorList: () => ({
    donors: [
      {
        id: 'd1',
        name: 'Ada',
        giftCount: 1,
        totalGiven: 200,
        firstGift: '2026-11-05',
        lastGift: '2026-11-05',
        donationIds: ['g1'],
      },
      {
        id: 'd2',
        name: 'Cy',
        giftCount: 1,
        totalGiven: 500,
        firstGift: '2025-10-01',
        lastGift: '2025-10-01',
        donationIds: ['g2'],
      },
    ],
    loading: false,
    error: null,
    contactsTruncated: false,
  }),
}));
vi.mock('../../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('../../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('@hooks/usePledges', () => ({
  usePledges: () => ({ pledges: [], loading: false, error: '' }),
}));

const ROWS = [
  { id: 'g1', donor_name: 'Ada', amount: 200, received_date: '2026-11-05' },
  { id: 'g2', donor_name: 'Cy', amount: 500, received_date: '2025-10-01' },
];

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider
      value={{ importGiving: vi.fn(), outreachState: 'drafts', cardKeys: new Set(['directory']) }}
    >
      <DonorCardDataProvider
        nonprofitId="np-1"
        donations={ROWS}
        now={new Date('2026-11-10T12:00:00Z')}
      >
        <DonorPeopleFromCardData retry={vi.fn()}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

describe('today expanded hooks', () => {
  it('filters Today queue by lens, opens directory, and redacts summary view', () => {
    const open = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: todayCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open,
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useTodayExpanded(ctx), { wrapper: Wrapper });
    expect(result.current.rows).toHaveLength(1);
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'quiet' }));
    expect(result.current.rows).toHaveLength(0);
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-directory' }));
    expect(open).toHaveBeenCalledWith('directory');

    const summary = renderHook(() => useTodayExpanded({ ...ctx, visibility: 'summary' }), {
      wrapper: Wrapper,
    });
    expect(summary.result.current.rows).toEqual([]);
  });

  it('switches Lapsed pyramid between LYBUNT and SYBUNT and opens retention', () => {
    const open = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: lapsedCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open,
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useLapsedExpanded(ctx), { wrapper: Wrapper });
    expect(result.current.graph?.kind).toBe('pyramid');
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'sybunt' }));
    expect(result.current.lens?.activeId).toBe('sybunt');
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-retention' }));
    expect(open).toHaveBeenCalledWith('retention');
  });
});
