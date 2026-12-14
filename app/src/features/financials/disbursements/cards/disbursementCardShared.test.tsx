import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  DisbursementsDataValue,
  type DisbursementsDataContextValue,
} from '../DisbursementsDataContext';
import type { DisbursementsSurfaceModel } from '../disbursementsProjection';
import {
  disbursementViewOnly,
  useDisbursementCardState,
  useDisbursementCardStateFor,
} from './disbursementCardShared';

const baseModel: DisbursementsSurfaceModel = {
  freshnessLabel: 'Bank synced Nov 26, 2026',
  hasAnyRequests: true,
  stagedDollars: 1500,
  stagedCount: 1,
  blockedCount: 0,
  readyCount: 1,
  requestRows: [],
  allStagedRequestRows: [],
  proofBackedFunds: [
    {
      fundId: 'f-1',
      fundName: 'Housing Grant',
      spentDollars: 5000,
      awardDollars: 10000,
      spentPercent: 50,
      proofBackedPercent: 100,
    },
  ],
  totalRestrictedFunds: 1,
  clawbackDollars: 0,
  clawbackPaymentCount: 0,
  fundBurnSpentPercent: 50,
  fundBurnPeriodPercent: 40,
  verifiedHouseholdsCount: 2,
  waitingCount: 1,
  waitingDollars: 1500,
  waitingReadyCount: 1,
  waitingSelfBlockedCount: 0,
  landlordAndUtilityCount: 3,
  missingW9Count: 0,
  bankAndBooksRows: [
    { key: 'bank', label: 'Bank feed', connected: true, syncLabel: 'Synced Nov 26, 2026' },
    { key: 'books', label: 'Books', connected: true, syncLabel: 'Connected' },
  ],
  runwayMonths: 5,
  runwayUnrestrictedDollars: 50000,
  runwayNote: 'Restricted funds not counted',
  approvalTrailRows: [],
  totalApprovalTrailCount: 0,
  nextDrawdownDollars: 5000,
  nextDrawdownDueLabel: 'Jun 30, 2027',
  nextDrawdownReceiptCount: 2,
  nextDrawdownExcludedCount: 0,
  nextDrawdownHashes: [],
};

const emptyModel: DisbursementsSurfaceModel = {
  ...baseModel,
  hasAnyRequests: false,
  stagedDollars: 0,
  stagedCount: 0,
  readyCount: 0,
  proofBackedFunds: [],
  totalRestrictedFunds: 0,
  fundBurnSpentPercent: 0,
  waitingCount: 0,
  waitingDollars: 0,
  waitingReadyCount: 0,
  landlordAndUtilityCount: 0,
  bankAndBooksRows: [
    { key: 'bank', label: 'Bank feed', connected: false, syncLabel: 'Not connected' },
    { key: 'books', label: 'Books', connected: false, syncLabel: 'Not connected' },
  ],
  runwayMonths: null,
  runwayUnrestrictedDollars: null,
  nextDrawdownDollars: 0,
  nextDrawdownReceiptCount: 0,
};

function makeCtx(over: Partial<DisbursementsDataContextValue> = {}): DisbursementsDataContextValue {
  return {
    nonprofitId: 'np-1',
    state: 'ready',
    errorMessage: null,
    overview: null,
    model: baseModel,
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
  (value: DisbursementsDataContextValue) =>
  ({ children }: { children: ReactNode }) => (
    <DisbursementsDataValue value={value}>{children}</DisbursementsDataValue>
  );

describe('disbursementCardShared', () => {
  it('gates view-only access to finance approvers and staff tiers', () => {
    expect(disbursementViewOnly({ tier: 3, role: 'auditor' })).toBe('Finance Approvers');
    expect(disbursementViewOnly({ tier: 5, role: 'volunteer' })).toBe(
      'Finance staff and caseworkers',
    );
    expect(disbursementViewOnly({ tier: 1, role: 'finance' })).toBeNull();
  });

  it('emits all 6 frame states (loading, error, not-connected, empty, stale, ready)', () => {
    expect(
      renderHook(() => useDisbursementCardState(), { wrapper: wrap(makeCtx({ state: 'loading' })) })
        .result.current,
    ).toEqual({ status: 'loading' });

    const retry = vi.fn();
    const errState = renderHook(() => useDisbursementCardState(), {
      wrapper: wrap(makeCtx({ state: 'error', retry })),
    }).result.current;
    expect(errState.status).toBe('error');
    if (errState.status === 'error') errState.retry();
    expect(retry).toHaveBeenCalledTimes(1);

    expect(
      renderHook(() => useDisbursementCardStateFor('client-disbursement-requests'), {
        wrapper: wrap(
          makeCtx({ model: emptyModel, plaidConnected: false, quickbooksConnected: false }),
        ),
      }).result.current,
    ).toMatchObject({ status: 'not-connected', source: 'your bank and books' });

    expect(
      renderHook(() => useDisbursementCardStateFor('client-disbursement-requests'), {
        wrapper: wrap(
          makeCtx({ model: emptyModel, plaidConnected: true, quickbooksConnected: false }),
        ),
      }).result.current,
    ).toMatchObject({ status: 'empty', title: 'No requests yet' });

    expect(
      renderHook(() => useDisbursementCardStateFor('disbursement-runway'), {
        wrapper: wrap(
          makeCtx({ model: emptyModel, plaidConnected: true, quickbooksConnected: false }),
        ),
      }).result.current,
    ).toEqual({ status: 'ready' });

    const stale = { updated: '3 days ago', refresh: vi.fn() };
    expect(
      renderHook(() => useDisbursementCardStateFor('payees'), {
        wrapper: wrap(makeCtx({ stale })),
      }).result.current,
    ).toEqual({ status: 'ready', stale });
  });
});
