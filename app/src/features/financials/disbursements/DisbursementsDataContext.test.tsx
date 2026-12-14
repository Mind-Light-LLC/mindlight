import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
  apiUpdate: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    api: { ...actual.api, update: mocks.apiUpdate },
  };
});

vi.mock('@api/domains/disbursements', () => ({
  getDisbursementsOverview: mocks.getOverview,
}));

vi.mock('@hooks/useFunds', () => ({
  useFunds: () => ({
    funds: [
      {
        id: 'fund-1',
        name: 'CalWORKs Housing',
        type: 'temporarily',
        balance: 20000,
        created_at: '2026-06-01T00:00:00Z',
        expires_at: '2027-06-01T00:00:00Z',
      },
    ],
  }),
}));

vi.mock('@hooks/usePlaidAccounts', () => ({
  usePlaidAccounts: () => ({
    isConnected: true,
    lastSync: new Date('2026-11-26T10:00:00Z'),
  }),
}));

vi.mock('../hooks/useConnectorRows', () => ({
  useConnectorRows: () => ({ quickbooksConnected: true }),
}));

vi.mock('../hooks/useFinancialsLogic', () => ({
  useFinancialsLogic: () => ({
    cashData: {
      cashKnown: true,
      unrestricted: 36000,
      provenanceCounts: { avgMonthlyBurn: 6000 },
    },
    monthlyBurn: 6000,
  }),
}));

import type { AssistanceRequest, DisbursementsOverview } from '@api/domains/disbursements';
import { DisbursementsDataProvider, useDisbursementsData } from './DisbursementsDataContext';

const baseReq: AssistanceRequest = {
  id: 'req-ready',
  nonprofitId: 'np-1',
  householdId: 'hh-1',
  householdName: 'Delgado',
  householdRestricted: false,
  enrollmentId: 'enr-1',
  programId: 'prog-1',
  receiptId: 'rec-1',
  fundId: 'fund-1',
  fundName: 'CalWORKs Housing',
  fundExpiresAt: '2027-06-01T00:00:00Z',
  fundRestrictionType: 'restricted',
  fundBalanceDollars: 20000,
  payeeKind: 'landlord',
  payeeName: 'Oak Properties',
  payeeVendorId: 'ven-1',
  payeeVendorW9Status: 'verified',
  amountCents: 150000,
  currency: 'USD',
  purpose: 'Rent',
  status: 'submitted',
  requestedBy: 'u-worker',
  approvedBy: null,
  approvedAt: null,
  paidAt: null,
  decisionReason: null,
  createdAt: '2026-11-25T10:00:00Z',
  updatedAt: '2026-11-25T10:00:00Z',
};

const blockedReq: AssistanceRequest = {
  ...baseReq,
  id: 'req-blocked',
  householdId: 'hh-2',
  householdName: 'Confidential Name',
  householdRestricted: true,
  receiptId: null,
  payeeKind: 'utility',
  payeeName: 'PG&E',
  payeeVendorW9Status: 'missing',
  amountCents: 40000,
};

const sampleOverview: DisbursementsOverview = {
  requests: [baseReq, blockedReq],
  evaluatedRequests: [
    {
      request: baseReq,
      proofLock: {
        requestId: 'req-ready',
        state: 'ready',
        blockingReasons: [],
        proofValidThrough: '2027-07-01T00:00:00Z',
      },
    },
    {
      request: blockedReq,
      proofLock: {
        requestId: 'req-blocked',
        state: 'blocked',
        blockingReasons: ['missing_payee_w9'],
        proofValidThrough: null,
      },
    },
  ],
  stagedAmountCents: 190000,
  stagedCount: 2,
  blockedCount: 1,
  readyCount: 1,
  clawbackRisk: { paymentCount: 1, amountCents: 40000, requestIds: ['req-blocked'] },
  waitingOnSecondApprover: {
    count: 2,
    amountCents: 190000,
    readyCount: 1,
    blockedBySelfCount: 0,
    items: [],
  },
  drawdownPacket: {
    amountCents: 0,
    receiptBackedPaymentCount: 0,
    excludedUnbackedCount: 0,
    nextDueAt: null,
    receiptHashes: [],
    funds: [],
  },
  payees: { landlordAndUtilityCount: 2, missingW9Count: 1 },
  households: [],
};

function Probe({ onReady }: { onReady: (ctx: ReturnType<typeof useDisbursementsData>) => void }) {
  const ctx = useDisbursementsData();
  if (ctx.state === 'ready') onReady(ctx);
  return <div data-testid="probe-state">{ctx.state}</div>;
}

describe('DisbursementsDataProvider', () => {
  beforeEach(() => {
    mocks.getOverview.mockReset();
    mocks.apiUpdate.mockReset();
  });

  it('refuses releasing a blocked payment and updates only ready second-approver requests', async () => {
    mocks.getOverview.mockResolvedValue({ data: sampleOverview, error: null });
    mocks.apiUpdate.mockResolvedValue({ data: {}, error: null });
    let captured: ReturnType<typeof useDisbursementsData> | null = null;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <DisbursementsDataProvider
          nonprofit={{ id: 'np-1', name: 'Org' }}
          actorUserId="u-finance"
          canApproveFinance={true}
        >
          <Probe
            onReady={(c) => {
              captured = c;
            }}
          />
        </DisbursementsDataProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('probe-state')).toHaveTextContent('ready'));

    let blockedOk = true;
    await act(async () => {
      blockedOk = await captured!.approveRequest('req-blocked');
    });
    expect(blockedOk).toBe(false);
    expect(mocks.apiUpdate).not.toHaveBeenCalled();

    let readyOk = false;
    await act(async () => {
      readyOk = await captured!.approveRequest('req-ready');
    });
    expect(readyOk).toBe(true);
    expect(mocks.apiUpdate).toHaveBeenCalledWith(
      'assistance_requests',
      'req-ready',
      expect.objectContaining({ status: 'approved', approved_by: 'u-finance' }),
    );
    expect(captured?.plaidConnected).toBe(true);
    expect(captured?.quickbooksConnected).toBe(true);

    act(() => {
      captured?.openReviewModal('req-ready');
    });
    await waitFor(() => expect(captured?.focusedRequestId).toBe('req-ready'));
    expect(captured?.reviewModalOpen).toBe(true);
  });
});
