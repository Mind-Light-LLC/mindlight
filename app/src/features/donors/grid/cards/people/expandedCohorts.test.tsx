import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from '../../data/cardHost';
import { newDonorsCard, segmentsCard } from './cards';
import { useNewDonorsExpanded, useSegmentsExpanded } from './expandedCohorts';

const deleteSegment = vi.hoisted(() => vi.fn());

vi.mock('../../../hooks/useDonorList', () => ({
  useDonorList: () => ({
    donors: [
      {
        id: 'd1',
        name: 'Ada',
        giftCount: 1,
        totalGiven: 1200,
        firstGift: '2026-11-01',
        lastGift: '2026-11-01',
        donationIds: ['g1'],
      },
    ],
    loading: false,
    error: null,
    contactsTruncated: false,
  }),
}));
vi.mock('../../../donor-segment-builder/useDonorSegments', () => ({
  useDonorSegments: () => ({
    savedSegments: [{ id: 'seg-1', name: 'Major Circle', count: 3 }],
    deleteSegment,
  }),
}));
vi.mock('../../../donor-segment-builder/useFiscalYearStartMonth', () => ({
  useFiscalYearStartMonth: () => 7,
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

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider
      value={{ importGiving: vi.fn(), outreachState: 'drafts', cardKeys: new Set() }}
    >
      <DonorCardDataProvider
        nonprofitId="np-1"
        donations={[{ id: 'g1', donor_name: 'Ada', amount: 1200, received_date: '2026-11-01' }]}
        now={new Date('2026-11-10T12:00:00Z')}
      >
        <DonorPeopleFromCardData retry={vi.fn()}>{children}</DonorPeopleFromCardData>
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

beforeEach(() => {
  deleteSegment.mockReset();
});

describe('people expandedCohorts hooks', () => {
  it('selects saved segments and deletes on confirmation action', () => {
    const open = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: segmentsCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open,
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useSegmentsExpanded(ctx), { wrapper: Wrapper });
    expect(result.current.statusPill).toBe('FY starts Jul');
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'saved', chipId: 'seg-1' }));
    expect(result.current.preview.title).toBe('Major Circle');
    act(() => result.current.handlers?.onAction?.({ actionId: 'delete-segment' }));
    expect(deleteSegment).toHaveBeenCalledWith('seg-1');
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-directory' }));
    expect(open).toHaveBeenCalledWith('directory');
  });

  it('lists new donors in full view and hides them in summary view', () => {
    const ctx: ExpandedStencilContext = {
      card: newDonorsCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useNewDonorsExpanded(ctx), { wrapper: Wrapper });
    expect(result.current.rows).toHaveLength(1);
    const summary = renderHook(() => useNewDonorsExpanded({ ...ctx, visibility: 'summary' }), {
      wrapper: Wrapper,
    });
    expect(summary.result.current.rows).toEqual([]);
  });
});
