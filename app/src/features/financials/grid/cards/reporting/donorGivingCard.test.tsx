import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { FinanceCardDataContext, type FinanceCardData } from '../../financeCardData';

const philMocks = vi.hoisted(() => ({
  openSidePortal: vi.fn(),
}));

vi.mock('@features/phil', () => ({
  openSidePortal: philMocks.openSidePortal,
}));

import { buildDonorGivingFace, donorGivingCard } from './donorGivingCard';

const retryPage = vi.fn();
const openDashboardTab = vi.fn();
const GIFTS = [
  {
    donor_id: 'd1',
    donor_name:
      'Metropolitan Philanthropic Foundation for Comprehensive Community Empowerment and Youth Services',
    amount: 2500,
    status: 'completed',
    received_date: '2026-04-10',
  },
  { donor_id: 'd2', amount: 400, status: 'completed' },
];

const wrap = (over: Partial<FinanceCardData> = {}) => {
  const value = {
    nonprofit: { id: 'org-1' },
    readiness: { state: 'ready', retry: retryPage },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: { currency: 'USD' },
    donations: GIFTS,
    canOpenDonors: true,
    openDashboardTab,
    ...over,
  } as unknown as FinanceCardData;
  return {
    wrapper: ({ children }: { children: ReactNode }) => (
      <FinanceCardDataContext.Provider value={value}>{children}</FinanceCardDataContext.Provider>
    ),
  };
};

function slotAt(visibility: CardSlot['visibility'] = 'full'): CardSlot {
  return {
    card: donorGivingCard.card,
    visibility,
    savedSize: donorGivingCard.card.defaultSize,
    size: donorGivingCard.card.defaultSize,
    sizeClass: '1x1',
    lifted: false,
    controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
  };
}

function expandedContext(over: Partial<ExpandedStencilContext> = {}): ExpandedStencilContext {
  return {
    card: donorGivingCard.card,
    page: 'finances',
    visibility: 'full',
    collapse: vi.fn(),
    open: vi.fn(),
    ...over,
  };
}

describe('donorGivingCard', () => {
  it('summarizes current-year giving on figure stencil, omits note at summary, and renders graph-explorer expanded stencil', () => {
    const { card, expanded, useCardState } = donorGivingCard;
    expect(card).toMatchObject({
      key: 'donor-giving',
      group: 'donor-detail',
      fixed: true,
      hasSummaryFace: false,
    });
    expect(expanded?.kind).toBe('graph-explorer');
    expect(donorGivingCard.Popup).toBeUndefined();

    const input = {
      readiness: { state: 'ready', retry: retryPage },
      readFailures: {},
      donations: GIFTS,
    };
    const face = buildDonorGivingFace(
      input as unknown as FinanceCardData,
      new Date('2026-11-10T00:00:00Z'),
    );
    expect(face).toMatchObject({
      state: 'ready',
      totalReceived: 2500,
      line: 'from 1 donor across 1 gift',
    });
    expect(face.note).toBe('1 gift has no date recorded.');

    const full = render(<CardFace module={donorGivingCard} slot={slotAt('full')} />, wrap());
    expect(screen.getByText('$2,500')).toBeInTheDocument();
    expect(screen.getByText('Undated gifts')).toBeInTheDocument();
    expect(
      screen.getByText('from 1 donor across 1 gift 1 gift has no date recorded.'),
    ).toBeInTheDocument();
    full.unmount();

    const summary = render(<CardFace module={donorGivingCard} slot={slotAt('summary')} />, wrap());
    expect(screen.getByText('from 1 donor across 1 gift')).toBeInTheDocument();
    expect(screen.queryByText(/no date recorded/)).toBeNull();
    summary.unmount();

    const quiet = render(
      <CardFace module={donorGivingCard} slot={slotAt('full')} />,
      wrap({ donations: [{ donor_id: 'd2', amount: 400, status: 'completed' }] }),
    );
    expect(screen.getByText('$0')).toBeInTheDocument();
    expect(quiet.container.querySelector('[data-zero="true"]')).not.toBeNull();
    quiet.unmount();

    const failMix = { readFailures: { cash: false, transactions: false, revenueMix: true } };
    const errHook = renderHook(useCardState, wrap(failMix));
    if (errHook.result.current.status === 'error') errHook.result.current.retry();
    expect(retryPage).toHaveBeenCalledTimes(1);
    expect(renderHook(useCardState, wrap({ donations: [] })).result.current.status).toBe('empty');

    const openCard = vi.fn();
    const expView = render(
      <ExpandedStencilSurface
        stencil={expanded!}
        context={expandedContext({ open: openCard })}
        title={card.title}
        icon={donorGivingCard.icon}
        page="finances"
      />,
      wrap(),
    );
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    expect(screen.getByText('Total received')).toBeInTheDocument();
    assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
    fireEvent.click(screen.getByRole('button', { name: 'Money in' }));
    expect(openCard).toHaveBeenCalledWith('income');
    fireEvent.click(screen.getByRole('button', { name: 'Open Donors' }));
    expect(openDashboardTab).toHaveBeenCalledWith('donors');
    fireEvent.click(screen.getByRole('button', { name: 'Giving brief' }));
    expect(philMocks.openSidePortal).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'open',
        tab: 'live_draft',
        liveDraft: expect.objectContaining({ title: 'Donor giving · Finance Brief' }),
      }),
    );
    expView.unmount();

    render(
      <ExpandedStencilSurface
        stencil={expanded!}
        context={expandedContext({ visibility: 'summary' })}
        title={card.title}
        icon={donorGivingCard.icon}
        page="finances"
      />,
      wrap(),
    );
    expect(screen.getByText(/Totals only/)).toBeInTheDocument();
    expect(screen.queryByText(/Metropolitan Philanthropic/)).toBeNull();
  });
});
