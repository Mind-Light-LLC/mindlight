import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  CardFrame,
  ExpandedStencilSurface,
  type CardModule,
  type CardSize,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';
import {
  DisbursementsDataValue,
  type DisbursementsDataContextValue,
} from '../DisbursementsDataContext';
import type { DisbursementsSurfaceModel } from '../disbursementsProjection';
import {
  APPROVAL_TRAIL_CARD,
  BANK_AND_BOOKS_CARD,
  DISBURSEMENT_RUNWAY_CARD,
  NEXT_DRAWDOWN_CARD,
  PAYEES_CARD,
} from './disbursementLedgerCards';

const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};

function slotAt(
  module: CardModule,
  sizeClass: CardSizeClass,
  visibility: CardSlot['visibility'] = 'full',
  sizeOverride?: CardSize,
): CardSlot {
  const size = sizeOverride ?? SIZES[sizeClass];
  return {
    card: module.card,
    visibility,
    savedSize: size,
    size,
    sizeClass,
    lifted: false,
    controls: {
      arranging: false,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
    },
  };
}

const model: DisbursementsSurfaceModel = {
  freshnessLabel: 'Bank synced Nov 26, 2026',
  hasAnyRequests: true,
  stagedDollars: 1500,
  stagedCount: 1,
  blockedCount: 0,
  readyCount: 1,
  requestRows: [],
  allStagedRequestRows: [],
  proofBackedFunds: [],
  totalRestrictedFunds: 0,
  clawbackDollars: 0,
  clawbackPaymentCount: 0,
  fundBurnSpentPercent: 25,
  fundBurnPeriodPercent: 30,
  verifiedHouseholdsCount: 4,
  waitingCount: 1,
  waitingDollars: 1500,
  waitingReadyCount: 1,
  waitingSelfBlockedCount: 0,
  landlordAndUtilityCount: 7,
  missingW9Count: 2,
  bankAndBooksRows: [
    { key: 'bank', label: 'Bank feed', connected: true, syncLabel: 'Synced Nov 26, 2026' },
    { key: 'books', label: 'Books', connected: false, syncLabel: 'Not connected' },
  ],
  runwayMonths: 6.4,
  runwayUnrestrictedDollars: 64000,
  runwayNote: 'Restricted funds not counted',
  approvalTrailRows: [1, 2, 3, 4, 5].map((i) => ({
    id: `ap-${i}`,
    amountFormatted: '$1,100',
    payeeName: `Payee ${i}`,
    residentLabel: i === 1 ? 'Confidential household' : `Resident ${i}`,
    requesterName: 'Caseworker',
    approverName: 'Finance approver',
    initialsChain: 'ST -> ST',
    dateLabel: `Nov ${26 - i}, 2026`,
    approvedAtIso: `2026-11-${26 - i}T12:00:00Z`,
  })),
  totalApprovalTrailCount: 5,
  nextDrawdownDollars: 9400,
  nextDrawdownDueLabel: 'Jun 30, 2027',
  nextDrawdownReceiptCount: 6,
  nextDrawdownExcludedCount: 1,
  nextDrawdownHashes: ['hash-1'],
};

function makeCtx(over: Partial<DisbursementsDataContextValue> = {}): DisbursementsDataContextValue {
  return {
    nonprofitId: 'np-1',
    state: 'ready',
    errorMessage: null,
    overview: null,
    model,
    actorUserId: 'u-finance',
    canApproveFinance: true,
    approvingId: null,
    actionError: null,
    reviewModalOpen: false,
    drawdownModalOpen: false,
    plaidConnected: true,
    quickbooksConnected: false,
    stale: null,
    focusedRequestId: null,
    openReviewModal: vi.fn(),
    closeReviewModal: vi.fn(),
    openDrawdownModal: vi.fn(),
    closeDrawdownModal: vi.fn(),
    retry: vi.fn(),
    approveRequest: vi.fn(),
    ...over,
  };
}

const wrap =
  (value: DisbursementsDataContextValue = makeCtx()) =>
  ({ children }: { children: ReactNode }) => (
    <DisbursementsDataValue value={value}>{children}</DisbursementsDataValue>
  );

describe('disbursementLedgerCards (cards 6-10)', () => {
  it('renders Payees, Bank and books roster, Runway, Approval trail feed, and Next drawdown', () => {
    const open = vi.fn();
    const view = render(
      <>
        <CardFace module={PAYEES_CARD} slot={slotAt(PAYEES_CARD, '1x1')} open={open} />
        <CardFace
          module={BANK_AND_BOOKS_CARD}
          slot={slotAt(BANK_AND_BOOKS_CARD, 'wide')}
          open={open}
        />
        <CardFace
          module={DISBURSEMENT_RUNWAY_CARD}
          slot={slotAt(DISBURSEMENT_RUNWAY_CARD, '1x1')}
          open={open}
        />
        <CardFace
          module={APPROVAL_TRAIL_CARD}
          slot={slotAt(APPROVAL_TRAIL_CARD, 'wide')}
          open={open}
        />
        <CardFace
          module={NEXT_DRAWDOWN_CARD}
          slot={slotAt(NEXT_DRAWDOWN_CARD, 'large')}
          open={open}
        />
      </>,
      { wrapper: wrap() },
    );

    expect(screen.getByText('2 missing a W-9')).toBeInTheDocument();
    expect(screen.getByText('Payments to payees missing a W-9 stay blocked.')).toBeInTheDocument();
    expect(screen.getByText('Bank feed')).toBeInTheDocument();
    expect(screen.getByText('Synced Nov 26, 2026')).toBeInTheDocument();
    expect(screen.getByText('6.4')).toBeInTheDocument();
    expect(screen.getByText('Restricted funds not counted')).toBeInTheDocument();
    expect(screen.getByText(/Confidential household/)).toBeInTheDocument();
    expect(screen.getAllByText(/Caseworker -> Finance approver/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Bank feed/ }));
    expect(open).toHaveBeenCalledWith({ item: 'bank' });

    fireEvent.click(screen.getByRole('button', { name: /Payee 2/ }));
    expect(open).toHaveBeenCalledWith({ item: 'ap-2' });

    fireEvent.click(screen.getByRole('button', { name: 'Open drawdown packet' }));
    expect(open).toHaveBeenCalledWith({ category: 'drawdown-packet' });
    view.unmount();
  });

  it('distinguishes DR-006 unknown runway from confirmed zero and never leaks UUIDs in approval trail', () => {
    const unknownRunwayModel: DisbursementsSurfaceModel = {
      ...model,
      runwayMonths: null,
      runwayUnrestrictedDollars: null,
    };
    const unknownView = render(
      <CardFace module={DISBURSEMENT_RUNWAY_CARD} slot={slotAt(DISBURSEMENT_RUNWAY_CARD, '1x1')} />,
      { wrapper: wrap(makeCtx({ model: unknownRunwayModel })) },
    );
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.getByText('Not recorded')).toBeInTheDocument();
    expect(unknownView.container.querySelector('[data-zero="true"]')).toBeNull();
    unknownView.unmount();

    const zeroRunwayModel: DisbursementsSurfaceModel = {
      ...model,
      runwayMonths: 0,
      runwayUnrestrictedDollars: 0,
    };
    const zeroView = render(
      <CardFace module={DISBURSEMENT_RUNWAY_CARD} slot={slotAt(DISBURSEMENT_RUNWAY_CARD, '1x1')} />,
      { wrapper: wrap(makeCtx({ model: zeroRunwayModel })) },
    );
    expect(zeroView.container.querySelector('[data-zero="true"]')).not.toBeNull();
    zeroView.unmount();

    const summaryView = render(
      <>
        <CardFace
          module={BANK_AND_BOOKS_CARD}
          slot={slotAt(BANK_AND_BOOKS_CARD, 'wide', 'summary')}
        />
        <CardFace
          module={APPROVAL_TRAIL_CARD}
          slot={slotAt(APPROVAL_TRAIL_CARD, 'wide', 'summary')}
        />
      </>,
      { wrapper: wrap() },
    );
    expect(screen.getByText('1 Connected')).toBeInTheDocument();
    expect(screen.getByText('1 Not connected')).toBeInTheDocument();
    expect(screen.queryByText('Bank feed')).toBeNull();
    expect(screen.queryByText(/Payee 1/)).toBeNull();
    expect(summaryView.container.textContent).not.toContain('a3b9c120');
  });

  it('launches drawdown modal from next-drawdown expanded stencil and verifies bank-and-books not-connected state', () => {
    const openDrawdownModal = vi.fn();
    const close = vi.fn();
    render(
      <ExpandedStencilSurface
        stencil={NEXT_DRAWDOWN_CARD.expanded!}
        context={{
          card: NEXT_DRAWDOWN_CARD.card,
          page: 'finances',
          visibility: 'full',
          collapse: close,
          open: vi.fn(),
        }}
        title={NEXT_DRAWDOWN_CARD.card.title}
        icon={NEXT_DRAWDOWN_CARD.icon}
        page="finances"
      />,
      { wrapper: wrap(makeCtx({ openDrawdownModal })) },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open drawdown packet' }));
    expect(close).toHaveBeenCalledTimes(1);
    expect(openDrawdownModal).toHaveBeenCalledTimes(1);

    expect(
      renderHook(BANK_AND_BOOKS_CARD.useCardState, {
        wrapper: wrap(makeCtx({ plaidConnected: false, quickbooksConnected: false })),
      }).result.current,
    ).toMatchObject({ status: 'not-connected', source: 'your bank and books' });

    const stale = { updated: '5 days ago', refresh: vi.fn() };
    const staleSlot = slotAt(PAYEES_CARD, '1x1');
    render(
      <CardFrame slot={staleSlot} icon={PAYEES_CARD.icon} state={{ status: 'ready', stale }}>
        <CardFace module={PAYEES_CARD} slot={staleSlot} stale />
      </CardFrame>,
      { wrapper: wrap(makeCtx({ stale })) },
    );
    expect(screen.getByTestId('card-stale')).toHaveTextContent('Last updated 5 days ago.');
  });
});
