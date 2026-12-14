import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import { DonorCardDataProvider } from '../../data/DonorCardData';
import { DonorsPageProvider } from '../../data/cardHost';
import { reportsCard, statementsCard } from './cards';
import { useReportsExpanded, useStatementsExpanded } from './expandedReports';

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
    amount: 500,
    received_date: '2026-04-10',
  },
  {
    id: 'g2',
    donor_name: 'Cy',
    donor_email: 'cy@example.org',
    amount: 250,
    received_date: '2025-05-01',
  },
];

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <DonorsPageProvider
      value={{ importGiving: vi.fn(), outreachState: 'drafts', cardKeys: new Set() }}
    >
      <DonorCardDataProvider
        nonprofitId="np-1"
        orgName="Lantern"
        donations={ROWS}
        now={new Date('2026-11-10T12:00:00Z')}
      >
        {children}
      </DonorCardDataProvider>
    </DonorsPageProvider>
  );
}

describe('giving expandedReports hooks', () => {
  it('routes Reports gallery actions to retention, lapsed, and statements', () => {
    const open = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: reportsCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open,
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useReportsExpanded(ctx), { wrapper: Wrapper });
    expect(result.current.items).toHaveLength(3);
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-retention' }));
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-lapsed' }));
    act(() => result.current.handlers?.onAction?.({ actionId: 'open-statements' }));
    expect(open).toHaveBeenCalledWith('retention');
    expect(open).toHaveBeenCalledWith('lapsed');
    expect(open).toHaveBeenCalledWith('statements');
  });

  it('switches Statements year chip and redacts names in summary view', () => {
    const fullCtx: ExpandedStencilContext = {
      card: statementsCard.card,
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
      readOnlyActor: false,
    };
    const { result } = renderHook(() => useStatementsExpanded(fullCtx), { wrapper: Wrapper });
    expect(result.current.items[0]?.title).toBe('Ada');
    expect(result.current.items[0]?.meta).toContain('no deductible amount is recorded');
    act(() => result.current.handlers?.onSelectChip?.({ groupId: 'lens', chipId: '2025' }));
    expect(result.current.items[0]?.title).toBe('Cy');

    const summaryCtx: ExpandedStencilContext = { ...fullCtx, visibility: 'summary' };
    const { result: summary } = renderHook(() => useStatementsExpanded(summaryCtx), {
      wrapper: Wrapper,
    });
    expect(summary.current.items).toEqual([]);
  });
});
