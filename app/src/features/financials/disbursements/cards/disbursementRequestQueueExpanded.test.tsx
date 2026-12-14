import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ExpandedStencilContext } from '@features/widgets';
import {
  DisbursementsDataValue,
  type DisbursementsDataContextValue,
} from '../DisbursementsDataContext';
import type { DisbursementsSurfaceModel } from '../disbursementsProjection';
import {
  AT_CLAWBACK_RISK_CARD,
  CLIENT_DISBURSEMENT_REQUESTS_CARD,
  WAITING_ON_YOU_CARD,
} from './disbursementRequestCards';
import {
  useAtClawbackRiskExpanded,
  useClientRequestsExpanded,
  useWaitingOnYouExpanded,
} from './disbursementRequestQueueExpanded';

const MODEL = {
  stagedDollars: 7_400,
  stagedCount: 2,
  blockedCount: 1,
  readyCount: 1,
  clawbackRiskDollars: 900,
  waitingOnYouCount: 1,
  allStagedRequestRows: [
    {
      id: 'req-1',
      payeeName: 'Oak Properties',
      residentLabel: 'Household A',
      payeeForResident: 'Oak Properties for Household A',
      amountCents: 650_000,
      amountFormatted: '$6,500',
      fundName: 'CalWORKs Housing',
      status: 'submitted',
      lockState: 'ready',
      lockChipLabel: 'Ready',
      proofOrBlockText: 'Proof valid',
      blockingReasons: [],
      requestedBy: 'u-worker',
      requesterName: 'Maya',
      requesterInitials: 'M',
      selfApprovalBlocked: false,
      canRelease: true,
      releaseBlockedReason: null,
    },
    {
      id: 'req-2',
      payeeName: 'PG&E',
      residentLabel: 'Household B',
      payeeForResident: 'PG&E for Household B',
      amountCents: 90_000,
      amountFormatted: '$900',
      fundName: 'Utility Relief',
      status: 'submitted',
      lockState: 'blocked',
      lockChipLabel: 'Blocked',
      proofOrBlockText: 'Missing W-9',
      blockingReasons: ['Missing W-9'],
      requestedBy: 'u-worker',
      requesterName: 'Maya',
      requesterInitials: 'M',
      selfApprovalBlocked: false,
      canRelease: false,
      releaseBlockedReason: 'Missing W-9',
    },
  ],
} as unknown as DisbursementsSurfaceModel;

function wrap(overrides: Partial<DisbursementsDataContextValue> = {}) {
  const value = {
    nonprofitId: 'org-1',
    loading: false,
    error: null,
    model: MODEL,
    canApproveFinance: true,
    approveRequest: vi.fn(),
    openReviewModal: vi.fn(),
    retry: vi.fn(),
    ...overrides,
  } as unknown as DisbursementsDataContextValue;
  return ({ children }: { children: ReactNode }) => (
    <DisbursementsDataValue value={value}>{children}</DisbursementsDataValue>
  );
}

const makeCtx = (
  card: ExpandedStencilContext['card'],
  visibility: 'full' | 'summary' = 'full',
): ExpandedStencilContext => ({
  card,
  page: 'finances',
  visibility,
  orgKey: 'org-1',
  collapse: vi.fn(),
  open: vi.fn(),
});

describe('disbursementRequestQueueExpanded', () => {
  it('builds client requests, clawback risk, and waiting-on-you queues with dual-control confirm', () => {
    const reqs = renderHook(
      () => useClientRequestsExpanded(makeCtx(CLIENT_DISBURSEMENT_REQUESTS_CARD.card)),
      { wrapper: wrap() },
    );
    expect(reqs.result.current.rows.length).toBeGreaterThan(0);

    const clawback = renderHook(
      () => useAtClawbackRiskExpanded(makeCtx(AT_CLAWBACK_RISK_CARD.card)),
      { wrapper: wrap() },
    );
    expect(clawback.result.current.rows.length).toBeGreaterThan(0);

    const waiting = renderHook(() => useWaitingOnYouExpanded(makeCtx(WAITING_ON_YOU_CARD.card)), {
      wrapper: wrap(),
    });
    expect(waiting.result.current.rows.length).toBeGreaterThan(0);
    expect(waiting.result.current.rows[0]?.actions[0]?.confirm?.prompt).toContain('$6,500');
  });
});
