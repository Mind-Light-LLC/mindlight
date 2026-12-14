import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../../data/cardHost';
import { commitmentsCard, directoryCard } from './cards';
import { useCommitmentsExpanded, useDirectoryExpanded } from './expanded';

vi.mock('../../../hooks/useDonorList', () => ({
  useDonorList: () => ({
    donors: [
      {
        id: 'd1',
        name: 'Ada',
        email: 'ada@example.org',
        giftCount: 2,
        totalGiven: 1500,
        firstGift: '2026-11-01',
        lastGift: '2026-11-05',
        donationIds: ['g1'],
      },
      {
        id: 'd2',
        name: 'Cy',
        email: null,
        giftCount: 1,
        totalGiven: 200,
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
vi.mock('../../../donor-households/useDonorHouseholds', () => ({
  useDonorHouseholds: () => ({ households: [], loading: false, error: null }),
}));
vi.mock('../../../donor-outreach-log/useOutreachApprovals', () => ({
  useOutreachApprovals: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('../../../donor-outreach-log/useOutreachActivity', () => ({
  useOutreachActivity: () => ({ items: [], loading: false, error: null }),
}));
vi.mock('@hooks/usePledges', () => ({
  usePledges: () => ({
    pledges: [
      {
        id: 'p1',
        donor_name: 'Ada',
        total_amount: 1000,
        received_amount: 250,
        status: 'active',
        installments: [
          {
            id: 'i1',
            due_date: '2026-10-01',
            amount: 250,
            received_amount: 0,
            status: 'scheduled',
          },
        ],
      },
    ],
    loading: false,
    error: '',
  }),
}));

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider
      value={{ importGiving: vi.fn(), outreachState: 'drafts', cardKeys: new Set() }}
    >
      <DonorCardDataProvider
        nonprofitId="np-1"
        donations={[]}
        now={new Date('2026-11-10T12:00:00Z')}
      >
        <DonorPeopleFromCardData retry={vi.fn()}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

describe('people expanded hooks', () => {
  it('filters Directory by lens and redacts in summary view', () => {
    const ctx: ExpandedStencilContext = {
      card: directoryCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useDirectoryExpanded(ctx), { wrapper: Wrapper });
    expect(result.current.items).toHaveLength(2);
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'major' }));
    expect(result.current.items).toHaveLength(1);
    expect(result.current.detail?.title).toBe('Ada');

    const summary = renderHook(() => useDirectoryExpanded({ ...ctx, visibility: 'summary' }), {
      wrapper: Wrapper,
    });
    expect(summary.result.current.items).toEqual([]);
    expect(summary.result.current.detail).toBeNull();
  });

  it('builds Commitments gantt lanes and navigates to pledge schedules', () => {
    const open = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: commitmentsCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open,
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useCommitmentsExpanded(ctx), { wrapper: Wrapper });
    expect(result.current.graph?.kind).toBe('gantt');
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'overdue' }));
    expect(result.current.lens?.activeId).toBe('overdue');
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-schedules' }));
    expect(open).toHaveBeenCalledWith('pledge-schedules');
  });
});
