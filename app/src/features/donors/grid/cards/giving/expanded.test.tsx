import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorsPageProvider } from '../../data/cardHost';
import { giftSizesCard, givingCard, retentionCard } from './cards';
import { useGiftSizesExpanded, useGivingExpanded, useRetentionExpanded } from './expanded';

vi.mock('../../../hooks/useDonorList', () => ({
  useDonorList: () => ({ donors: [], loading: false, error: null, contactsTruncated: false }),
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
  {
    id: 'g1',
    donor_name: 'Ada',
    donor_email: 'ada@example.org',
    amount: 1200,
    received_date: '2026-03-10',
  },
  {
    id: 'g2',
    donor_name: 'Ada',
    donor_email: 'ada@example.org',
    amount: 500,
    received_date: '2025-05-01',
  },
  {
    id: 'g3',
    donor_name: 'Cy',
    donor_email: 'cy@example.org',
    amount: 50,
    received_date: '2024-06-01',
  },
];

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider
      value={{ importGiving: vi.fn(), outreachState: 'drafts', cardKeys: new Set() }}
    >
      <DonorCardDataProvider
        nonprofitId="np-1"
        donations={ROWS}
        now={new Date('2026-11-10T12:00:00Z')}
      >
        {children}
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

const ctxOf = (card: ExpandedStencilContext['card'], open = vi.fn()): ExpandedStencilContext => ({
  card,
  visibility: 'full',
  collapse: vi.fn(),
  open,
  readOnlyActor: false,
});

describe('giving expanded hooks', () => {
  it('switches Giving lens between monthly and cumulative and opens gift sizes', () => {
    const open = vi.fn();
    const { result } = renderHook(() => useGivingExpanded(ctxOf(givingCard.card, open)), {
      wrapper: Wrapper,
    });
    expect(result.current.headline).toBe('$1,200');
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'cumulative' }));
    expect(result.current.lens?.activeId).toBe('cumulative');
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-gift-sizes' }));
    expect(open).toHaveBeenCalledWith('gift-sizes');
  });

  it('switches Retention lens and opens lapsed', () => {
    const open = vi.fn();
    const { result } = renderHook(() => useRetentionExpanded(ctxOf(retentionCard.card, open)), {
      wrapper: Wrapper,
    });
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'all' }));
    expect(result.current.lens?.activeId).toBe('all');
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-lapsed' }));
    expect(open).toHaveBeenCalledWith('lapsed');
  });

  it('switches Gift Sizes lens between count and dollars', () => {
    const open = vi.fn();
    const { result } = renderHook(() => useGiftSizesExpanded(ctxOf(giftSizesCard.card, open)), {
      wrapper: Wrapper,
    });
    expect(result.current.headline).toBe('1 gifts');
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: 'dollars' }));
    expect(result.current.headline).toBe('$1,200');
  });
});
