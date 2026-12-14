import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ExpandedStencilSurface,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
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
import {
  AT_CLAWBACK_RISK_CARD,
  CLIENT_DISBURSEMENT_REQUESTS_CARD,
  FUND_BURN_CARD,
  PROOF_BACKED_FUNDS_CARD,
  WAITING_ON_YOU_CARD,
} from './disbursementRequestCards';

const LONG_NAME =
  'Metropolitan Community Housing & Emergency Utility Stabilization Partnership Foundation';

const ALL_CARDS: readonly CardModule[] = [
  CLIENT_DISBURSEMENT_REQUESTS_CARD,
  WAITING_ON_YOU_CARD,
  PROOF_BACKED_FUNDS_CARD,
  AT_CLAWBACK_RISK_CARD,
  FUND_BURN_CARD,
  PAYEES_CARD,
  BANK_AND_BOOKS_CARD,
  DISBURSEMENT_RUNWAY_CARD,
  APPROVAL_TRAIL_CARD,
  NEXT_DRAWDOWN_CARD,
];

function makeModel(stress = false): DisbursementsSurfaceModel {
  const payeeA = stress ? LONG_NAME : 'Oak Properties';
  const payeeB = stress ? `${LONG_NAME} Utilities Division` : 'PG&E';
  const fundA = stress ? `${LONG_NAME} Restricted Housing Grant` : 'CalWORKs Housing';
  const residentA = stress ? `Household of ${LONG_NAME}` : 'Confidential household';
  return {
    freshnessLabel: 'Bank synced Nov 26, 2026',
    hasAnyRequests: true,
    stagedDollars: stress ? 12450000 : 7400,
    stagedCount: 3,
    blockedCount: 1,
    readyCount: 2,
    requestRows: [],
    allStagedRequestRows: [
      {
        id: 'req-1',
        payeeName: payeeA,
        residentLabel: residentA,
        payeeForResident: `${payeeA} for ${residentA}`,
        amountCents: 650_000,
        amountFormatted: '$6,500',
        fundName: fundA,
        status: 'submitted',
        lockState: 'ready',
        lockChipLabel: 'Ready',
        proofOrBlockText: 'Proof valid through May 15, 2027',
        blockingReasons: [],
        requestedBy: 'u-worker',
        requesterName: 'Maya Caseworker',
        requesterInitials: 'MC',
        selfApprovalBlocked: false,
        canRelease: true,
        releaseBlockedReason: null,
      },
      {
        id: 'req-2',
        payeeName: payeeB,
        residentLabel: 'Rivera',
        payeeForResident: `${payeeB} for Rivera`,
        amountCents: 90_000,
        amountFormatted: '$900',
        fundName: 'Utility Relief',
        status: 'submitted',
        lockState: 'blocked',
        lockChipLabel: 'Blocked',
        proofOrBlockText: 'Missing payee W-9 and proof expiring',
        blockingReasons: ['missing_payee_w9', 'expired_or_missing_proof'],
        requestedBy: 'u-worker',
        requesterName: 'Maya Caseworker',
        requesterInitials: 'MC',
        selfApprovalBlocked: false,
        canRelease: false,
        releaseBlockedReason: 'Blocked: Missing payee W-9',
      },
      {
        id: 'req-3',
        payeeName: 'Bay Rentals',
        residentLabel: 'Nguyen',
        payeeForResident: 'Bay Rentals for Nguyen',
        amountCents: 120_000,
        amountFormatted: '$1,200',
        fundName: fundA,
        status: 'submitted',
        lockState: 'ready',
        lockChipLabel: 'Ready',
        proofOrBlockText: 'Proof valid through Aug 1, 2027',
        blockingReasons: [],
        requestedBy: 'u-finance',
        requesterName: 'Current Finance User',
        requesterInitials: 'CF',
        selfApprovalBlocked: true,
        canRelease: false,
        releaseBlockedReason: 'Second approver required: requester cannot approve',
      },
    ],
    proofBackedFunds: [
      {
        fundId: 'fund-1',
        fundName: fundA,
        spentDollars: stress ? 8400000 : 15000,
        awardDollars: stress ? 12450000 : 50000,
        spentPercent: 67,
        proofBackedPercent: 92,
      },
      {
        fundId: 'fund-2',
        fundName: stress ? `${LONG_NAME} Relief` : 'Utility Relief',
        spentDollars: 4000,
        awardDollars: 10000,
        spentPercent: 40,
        proofBackedPercent: 72,
      },
    ],
    totalRestrictedFunds: 2,
    totalRestrictedSpentDollars: stress ? 8404000 : 19000,
    totalRestrictedAwardDollars: stress ? 12460000 : 60000,
    clawbackDollars: stress ? 1250000 : 900,
    clawbackPaymentCount: 1,
    fundBurnSpentPercent: 52,
    fundBurnPeriodPercent: 40,
    verifiedHouseholdsCount: 14,
    waitingCount: 3,
    waitingDollars: stress ? 12450000 : 8600,
    waitingReadyCount: 1,
    waitingSelfBlockedCount: 1,
    landlordAndUtilityCount: 3,
    missingW9Count: 1,
    bankAndBooksRows: [
      { key: 'bank', label: 'Bank feed', connected: true, syncLabel: 'Synced Nov 26, 2026' },
      { key: 'books', label: 'Books', connected: false, syncLabel: 'Not connected' },
    ],
    runwayMonths: 5.5,
    runwayUnrestrictedDollars: stress ? 12450000 : 55000,
    runwayNote: 'Restricted funds not counted',
    approvalTrailRows: [
      {
        id: 'ap-1',
        amountFormatted: '$1,500',
        payeeName: payeeA,
        residentLabel: residentA,
        requesterName: 'Maya Caseworker',
        approverName: 'Jordan Treasurer',
        initialsChain: 'MC -> JT',
        dateLabel: 'Nov 24, 2026',
        approvedAtIso: '2026-11-24T12:00:00Z',
      },
    ],
    totalApprovalTrailCount: 1,
    nextDrawdownDollars: stress ? 12450000 : 15000,
    nextDrawdownDueLabel: 'Jun 30, 2027',
    nextDrawdownReceiptCount: 8,
    nextDrawdownExcludedCount: 1,
    nextDrawdownHashes: ['sha256:a3b9c12098f09123456789abcdef'],
  };
}

function makeCtx(over: Partial<DisbursementsDataContextValue> = {}): DisbursementsDataContextValue {
  return {
    nonprofitId: 'np-1',
    state: 'ready',
    errorMessage: null,
    overview: null,
    model: makeModel(false),
    actorUserId: 'u-finance',
    canApproveFinance: true,
    approvingId: null,
    actionError: null,
    reviewModalOpen: false,
    drawdownModalOpen: false,
    plaidConnected: true,
    quickbooksConnected: false,
    stale: null,
    openReviewModal: vi.fn(),
    closeReviewModal: vi.fn(),
    openDrawdownModal: vi.fn(),
    closeDrawdownModal: vi.fn(),
    retry: vi.fn().mockResolvedValue(undefined),
    approveRequest: vi.fn().mockResolvedValue(true),
    ...over,
  };
}

function renderExpanded(
  mod: CardModule,
  opts: {
    ctx?: Partial<DisbursementsDataContextValue>;
    visibility?: 'full' | 'summary';
    readOnlyActor?: string | null;
    collapse?: () => void;
    onDataMutated?: (keys?: readonly string[]) => void;
  } = {},
) {
  expect(mod.expanded).toBeDefined();
  expect(mod.Popup).toBeUndefined();
  const dataValue = makeCtx(opts.ctx);
  const context: ExpandedStencilContext = {
    card: mod.card,
    page: 'finances',
    visibility: opts.visibility ?? 'full',
    collapse: opts.collapse ?? vi.fn(),
    open: vi.fn(),
    onDataMutated: opts.onDataMutated,
    readOnlyActor: opts.readOnlyActor ?? null,
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <DisbursementsDataValue value={dataValue}>{children}</DisbursementsDataValue>
  );
  return {
    dataValue,
    ...render(
      <ExpandedStencilSurface
        stencil={mod.expanded!}
        context={context}
        title={mod.card.title}
        icon={mod.icon}
        page="finances"
      />,
      { wrapper },
    ),
  };
}

describe('Disbursement expanded stencils', () => {
  it.each(ALL_CARDS.map((m) => [m.card.key, m] as const))(
    'renders %s with zero bubble overflow in normal and long-text stress modes',
    (_key, mod) => {
      const normal = renderExpanded(mod);
      assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
      normal.unmount();

      renderExpanded(mod, { ctx: { model: makeModel(true) } });
      assertZeroBubbleOverflow(screen.getByTestId('expanded-stencil-layer'));
    },
  );

  it('requires confirm with full amount, recipient, and dual-control note before approving >= $5,000', async () => {
    const approveRequest = vi.fn().mockResolvedValue(true);
    const onDataMutated = vi.fn();
    renderExpanded(CLIENT_DISBURSEMENT_REQUESTS_CARD, {
      ctx: { approveRequest },
      onDataMutated,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Approve payment' }));
    expect(approveRequest).not.toHaveBeenCalled();

    const expectedPrompt =
      'Approve $6,500 to Oak Properties for Confidential household (dual-control approval required at or above $5,000)?';
    const confirmGroup = screen.getByRole('group', { name: expectedPrompt });
    fireEvent.click(within(confirmGroup).getByRole('button', { name: 'Approve payment' }));

    await waitFor(() => expect(approveRequest).toHaveBeenCalledWith('req-1'));
    expect(onDataMutated).toHaveBeenCalled();
  });

  it('blocks self-approval and hides all writes for readOnlyActor', () => {
    renderExpanded(WAITING_ON_YOU_CARD);
    // Only req-1 is approvable; req-2 (blocked) and req-3 (self-requested) are Locked
    expect(screen.getAllByRole('button', { name: 'Approve payment' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Locked' })).toHaveLength(2);
    expect(screen.getByText('Needs 2nd approver')).toBeInTheDocument();

    const ro = renderExpanded(CLIENT_DISBURSEMENT_REQUESTS_CARD, {
      readOnlyActor: 'Finance Approvers',
    });
    expect(screen.getByTestId('expanded-readonly-note')).toHaveTextContent(
      'Finance Approvers can act on this card.',
    );
    expect(within(ro.container).queryByRole('button', { name: 'Approve payment' })).toBeNull();
  });

  it('hides names, notes, and account details at summary visibility', () => {
    const reqView = renderExpanded(CLIENT_DISBURSEMENT_REQUESTS_CARD, { visibility: 'summary' });
    expect(reqView.container.textContent).not.toContain('Oak Properties');
    expect(reqView.container.textContent).not.toContain('Maya Caseworker');
    reqView.unmount();

    const trailView = renderExpanded(APPROVAL_TRAIL_CARD, { visibility: 'summary' });
    expect(trailView.container.textContent).not.toContain('Oak Properties');
    expect(trailView.container.textContent).not.toContain('Jordan Treasurer');
    trailView.unmount();

    const bankView = renderExpanded(BANK_AND_BOOKS_CARD, { visibility: 'summary' });
    expect(bankView.container.textContent).not.toContain('Synced Nov 26, 2026');
    bankView.unmount();

    const drawdownView = renderExpanded(NEXT_DRAWDOWN_CARD, { visibility: 'summary' });
    expect(drawdownView.container.textContent).not.toContain('a3b9c120');
  });

  it('opens drawdown modal from next-drawdown creator studio', () => {
    const openDrawdownModal = vi.fn();
    const collapse = vi.fn();
    renderExpanded(NEXT_DRAWDOWN_CARD, { ctx: { openDrawdownModal }, collapse });
    fireEvent.click(screen.getByRole('button', { name: 'Open drawdown packet' }));
    expect(collapse).toHaveBeenCalledTimes(1);
    expect(openDrawdownModal).toHaveBeenCalledTimes(1);
  });
});
