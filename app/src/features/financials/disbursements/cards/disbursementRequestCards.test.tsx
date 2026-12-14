import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  CardFrame,
  type CardModule,
  type CardSize,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';
import {
  DisbursementsDataValue,
  type DisbursementsDataContextValue,
} from '../DisbursementsDataContext';
import type { DisbursementRequestRowView } from '../disbursementsGuards';
import type { DisbursementsSurfaceModel } from '../disbursementsProjection';
import {
  AT_CLAWBACK_RISK_CARD,
  CLIENT_DISBURSEMENT_REQUESTS_CARD,
  FUND_BURN_CARD,
  PROOF_BACKED_FUNDS_CARD,
  WAITING_ON_YOU_CARD,
  disbursementViewOnly,
} from './disbursementRequestCards';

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

function makeRequestRow(idx: number): DisbursementRequestRowView {
  return {
    id: `req-${idx}`,
    payeeName: `Payee ${idx}`,
    residentLabel: idx === 1 ? 'Confidential household' : `Resident ${idx}`,
    payeeForResident: `Payee ${idx} for ${idx === 1 ? 'Confidential household' : `Resident ${idx}`}`,
    amountCents: 120_000,
    amountFormatted: '$1,200',
    fundName: 'Rent Fund',
    status: 'submitted',
    lockState: idx % 2 === 0 ? 'ready' : 'blocked',
    lockChipLabel: idx % 2 === 0 ? 'Ready' : 'Blocked',
    proofOrBlockText: idx % 2 === 0 ? 'Proof valid through Jun 1, 2027' : 'Missing payee W-9',
    blockingReasons: idx % 2 === 0 ? [] : ['missing_payee_w9'],
    requestedBy: 'u-worker',
    requesterName: 'Casey Worker',
    requesterInitials: 'CW',
    selfApprovalBlocked: false,
    canRelease: idx % 2 === 0,
    releaseBlockedReason: idx % 2 === 0 ? null : 'Blocked: Missing payee W-9',
  };
}

const sampleModel: DisbursementsSurfaceModel = {
  freshnessLabel: 'Bank synced Nov 26, 2026',
  hasAnyRequests: true,
  stagedDollars: 7200,
  stagedCount: 6,
  blockedCount: 3,
  readyCount: 3,
  requestRows: [1, 2, 3, 4, 5, 6].map(makeRequestRow),
  allStagedRequestRows: [1, 2, 3, 4, 5, 6].map(makeRequestRow),
  proofBackedFunds: [1, 2, 3].map((idx) => ({
    fundId: `f-${idx}`,
    fundName: `Restricted Fund ${idx}`,
    spentDollars: 10000 * idx,
    awardDollars: 40000,
    spentPercent: 25 * idx,
    proofBackedPercent: 95,
  })),
  totalRestrictedFunds: 3,
  totalRestrictedSpentDollars: 60000,
  totalRestrictedAwardDollars: 120000,
  clawbackDollars: 2400,
  clawbackPaymentCount: 2,
  fundBurnSpentPercent: 42,
  fundBurnPeriodPercent: 50,
  verifiedHouseholdsCount: 9,
  waitingCount: 3,
  waitingDollars: 3600,
  waitingReadyCount: 2,
  waitingSelfBlockedCount: 1,
  landlordAndUtilityCount: 5,
  missingW9Count: 2,
  bankAndBooksRows: [
    { key: 'bank', label: 'Bank feed', connected: true, syncLabel: 'Synced Nov 26, 2026' },
    { key: 'books', label: 'Books', connected: true, syncLabel: 'Connected' },
  ],
  runwayMonths: 5.2,
  runwayUnrestrictedDollars: 52000,
  runwayNote: 'Restricted funds not counted',
  approvalTrailRows: [],
  totalApprovalTrailCount: 0,
  nextDrawdownDollars: 8500,
  nextDrawdownDueLabel: 'Jun 30, 2027',
  nextDrawdownReceiptCount: 4,
  nextDrawdownExcludedCount: 0,
  nextDrawdownHashes: [],
};

function makeCtx(over: Partial<DisbursementsDataContextValue> = {}): DisbursementsDataContextValue {
  return {
    nonprofitId: 'np-1',
    state: 'ready',
    errorMessage: null,
    overview: null,
    model: sampleModel,
    actorUserId: 'u-finance',
    canApproveFinance: true,
    approvingId: null,
    actionError: null,
    reviewModalOpen: false,
    drawdownModalOpen: false,
    plaidConnected: true,
    quickbooksConnected: true,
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

describe('disbursementRequestCards (cards 1-5)', () => {
  it('renders Client disbursement requests through actions stencil across sizes and opens item filter', () => {
    const open = vi.fn();
    const view = render(
      <CardFace
        module={CLIENT_DISBURSEMENT_REQUESTS_CARD}
        slot={slotAt(CLIENT_DISBURSEMENT_REQUESTS_CARD, 'large')}
        open={open}
      />,
      { wrapper: wrap() },
    );

    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('requests')).toBeInTheDocument();
    expect(screen.getByText('Payee 1 for Confidential household')).toBeInTheDocument();
    expect(screen.getAllByText('Ready').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Blocked').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Payee 1 for Confidential household/ }));
    expect(open).toHaveBeenCalledWith({ item: 'req-1' });
    view.unmount();

    render(
      <CardFace
        module={CLIENT_DISBURSEMENT_REQUESTS_CARD}
        slot={slotAt(CLIENT_DISBURSEMENT_REQUESTS_CARD, 'wide', 'summary')}
      />,
      { wrapper: wrap() },
    );
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Payee 1 for Confidential household')).toBeNull();
  });

  it('renders Proof-backed funds meters across 2x1 and 4x1, opens category filter, and redacts at summary', () => {
    const open = vi.fn();
    const view = render(
      <CardFace
        module={PROOF_BACKED_FUNDS_CARD}
        slot={slotAt(PROOF_BACKED_FUNDS_CARD, 'wide', 'full', { colSpan: 4, rowSpan: 1 })}
        open={open}
      />,
      { wrapper: wrap() },
    );

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('95% proof-backed')).toBeInTheDocument();
    expect(screen.getByText('Restricted Fund 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Restricted Fund 1/ }));
    expect(open).toHaveBeenCalledWith({ category: 'f-1' });
    view.unmount();

    render(
      <CardFace
        module={PROOF_BACKED_FUNDS_CARD}
        slot={slotAt(PROOF_BACKED_FUNDS_CARD, 'wide', 'summary')}
      />,
      { wrapper: wrap() },
    );
    expect(screen.getByText('Restricted funds')).toBeInTheDocument();
    expect(screen.queryByText('Restricted Fund 1')).toBeNull();
  });

  it('renders At clawback risk, Fund burn, and Waiting on you with zero states and summary redaction', () => {
    const view = render(
      <>
        <CardFace module={AT_CLAWBACK_RISK_CARD} slot={slotAt(AT_CLAWBACK_RISK_CARD, '1x1')} />
        <CardFace module={FUND_BURN_CARD} slot={slotAt(FUND_BURN_CARD, '1x1')} />
        <CardFace module={WAITING_ON_YOU_CARD} slot={slotAt(WAITING_ON_YOU_CARD, '1x1')} />
      </>,
      { wrapper: wrap() },
    );

    expect(screen.getByText('$2,400')).toBeInTheDocument();
    expect(
      screen.getByText(/2 payments whose proof expires before the grant period ends/),
    ).toBeInTheDocument();
    expect(screen.getByText('42%')).toBeInTheDocument();
    expect(
      screen.getByText('50% of grant period passed · 9 households verified'),
    ).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(
      screen.getByText(/\$3,600 waiting for a second approver from Finance \(1 requested by you/),
    ).toBeInTheDocument();
    expect(disbursementViewOnly({ tier: 3, role: 'auditor' })).toBe('Finance Approvers');
    view.unmount();

    const summaryWaiting = render(
      <CardFace
        module={WAITING_ON_YOU_CARD}
        slot={slotAt(WAITING_ON_YOU_CARD, '1x1', 'summary')}
      />,
      { wrapper: wrap() },
    );
    expect(screen.queryByText(/requested by you/)).toBeNull();
    summaryWaiting.unmount();

    const zeroModel: DisbursementsSurfaceModel = {
      ...sampleModel,
      stagedCount: 0,
      requestRows: [],
      clawbackDollars: 0,
      clawbackPaymentCount: 0,
      fundBurnSpentPercent: 0,
      waitingCount: 0,
      waitingDollars: 0,
      waitingSelfBlockedCount: 0,
    };
    const zeroView = render(
      <>
        <CardFace
          module={CLIENT_DISBURSEMENT_REQUESTS_CARD}
          slot={slotAt(CLIENT_DISBURSEMENT_REQUESTS_CARD, 'large')}
        />
        <CardFace module={AT_CLAWBACK_RISK_CARD} slot={slotAt(AT_CLAWBACK_RISK_CARD, '1x1')} />
        <CardFace module={WAITING_ON_YOU_CARD} slot={slotAt(WAITING_ON_YOU_CARD, '1x1')} />
      </>,
      { wrapper: wrap(makeCtx({ model: zeroModel })) },
    );
    expect(screen.getByText('No staged client assistance requests right now.')).toBeInTheDocument();
    expect(screen.getByText('Protected')).toBeInTheDocument();
    expect(screen.getByText('All caught up')).toBeInTheDocument();
    expect(zeroView.container.querySelectorAll('[data-zero="true"]').length).toBeGreaterThanOrEqual(
      3,
    );
  });

  it('surfaces all 6 CardFrame states via useCardState and stale rendering', () => {
    const emptyModel: DisbursementsSurfaceModel = {
      ...sampleModel,
      hasAnyRequests: false,
      stagedCount: 0,
      stagedDollars: 0,
      requestRows: [],
      proofBackedFunds: [],
      totalRestrictedFunds: 0,
      waitingCount: 0,
      landlordAndUtilityCount: 0,
      runwayMonths: null,
      runwayUnrestrictedDollars: null,
    };

    const retry = vi.fn();
    expect(
      renderHook(AT_CLAWBACK_RISK_CARD.useCardState, {
        wrapper: wrap(makeCtx({ state: 'loading' })),
      }).result.current,
    ).toEqual({ status: 'loading' });

    const err = renderHook(AT_CLAWBACK_RISK_CARD.useCardState, {
      wrapper: wrap(makeCtx({ state: 'error', retry })),
    }).result.current;
    expect(err.status).toBe('error');
    if (err.status === 'error') err.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    expect(
      renderHook(AT_CLAWBACK_RISK_CARD.useCardState, {
        wrapper: wrap(
          makeCtx({ model: emptyModel, plaidConnected: false, quickbooksConnected: false }),
        ),
      }).result.current,
    ).toMatchObject({ status: 'not-connected', source: 'your bank and books' });

    expect(
      renderHook(PROOF_BACKED_FUNDS_CARD.useCardState, {
        wrapper: wrap(makeCtx({ model: emptyModel, plaidConnected: true })),
      }).result.current,
    ).toMatchObject({ status: 'empty', title: 'No restricted funds' });

    const stale = { updated: '3 days ago', refresh: vi.fn() };
    const staleSlot = slotAt(AT_CLAWBACK_RISK_CARD, '1x1');
    render(
      <CardFrame
        slot={staleSlot}
        icon={AT_CLAWBACK_RISK_CARD.icon}
        state={{ status: 'ready', stale }}
      >
        <CardFace module={AT_CLAWBACK_RISK_CARD} slot={staleSlot} stale />
      </CardFrame>,
      { wrapper: wrap(makeCtx({ stale })) },
    );
    expect(screen.getByTestId('card-stale')).toHaveTextContent('Last updated 3 days ago.');
  });
});
