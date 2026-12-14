import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
}));

vi.mock('@api/domains/disbursements', () => ({
  getDisbursementsOverview: mocks.getOverview,
}));

vi.mock('@hooks/useFunds', () => ({
  useFunds: () => ({
    funds: [
      {
        id: 'fund-liheap',
        name: 'LIHEAP fund',
        type: 'temporarily',
        balance: 488000,
        created_at: '2026-10-01T00:00:00Z',
        expires_at: '2027-09-30T00:00:00Z',
      },
    ],
  }),
}));

vi.mock('@hooks/usePlaidAccounts', () => ({
  usePlaidAccounts: () => ({
    isConnected: true,
    lastSync: new Date('2026-12-01T10:00:00Z'),
  }),
}));

vi.mock('../hooks/useConnectorRows', () => ({
  useConnectorRows: () => ({ quickbooksConnected: true }),
}));

vi.mock('../hooks/useFinancialsLogic', () => ({
  useFinancialsLogic: () => ({
    cashData: {
      cashKnown: true,
      unrestricted: 120000,
      provenanceCounts: { avgMonthlyBurn: 20000 },
    },
    monthlyBurn: 20000,
  }),
}));

import type { AssistanceRequest, DisbursementsOverview } from '@api/domains/disbursements';
import {
  loadDisbursementsBorrowedData,
  type DisbursementsBorrowedDataProps,
  type DisbursementsBorrowedSnapshot,
} from '../index';
import { DisbursementsBorrowedData } from './index';

const paidRequest: AssistanceRequest = {
  id: 'P-0219',
  nonprofitId: 'np-liheap',
  householdId: 'hh-1',
  householdName: 'Confidential Household',
  householdRestricted: true,
  enrollmentId: 'enr-1',
  programId: 'prog-liheap',
  receiptId: 'rec-219',
  fundId: 'fund-liheap',
  fundName: 'LIHEAP fund',
  fundExpiresAt: '2027-09-30T00:00:00Z',
  fundRestrictionType: 'restricted',
  fundBalanceDollars: 488000,
  payeeKind: 'utility',
  payeeName: 'PG&E',
  payeeVendorId: 'ven-pge',
  payeeVendorW9Status: 'verified',
  amountCents: 61200000,
  currency: 'USD',
  purpose: 'Utility bill assistance',
  status: 'paid',
  requestedBy: 'u-marisol',
  approvedBy: 'u-daniel',
  approvedAt: '2026-11-30T15:00:00Z',
  paidAt: '2026-12-01T12:00:00Z',
  decisionReason: null,
  createdAt: '2026-11-29T10:00:00Z',
  updatedAt: '2026-12-01T12:00:00Z',
};

const sampleOverview: DisbursementsOverview = {
  requests: [paidRequest],
  evaluatedRequests: [
    {
      request: paidRequest,
      proofLock: {
        requestId: 'P-0219',
        state: 'ready',
        blockingReasons: [],
        proofValidThrough: '2027-09-30T00:00:00Z',
      },
    },
  ],
  stagedAmountCents: 0,
  stagedCount: 0,
  blockedCount: 0,
  readyCount: 0,
  clawbackRisk: { paymentCount: 0, amountCents: 0, requestIds: [] },
  waitingOnSecondApprover: {
    count: 0,
    amountCents: 0,
    readyCount: 0,
    blockedBySelfCount: 0,
    items: [],
  },
  drawdownPacket: {
    amountCents: 61200000,
    receiptBackedPaymentCount: 1,
    excludedUnbackedCount: 0,
    nextDueAt: '2027-09-30T00:00:00Z',
    receiptHashes: ['hash-219'],
    funds: [
      {
        fundId: 'fund-liheap',
        fundName: 'LIHEAP fund',
        totalAmountCents: 61200000,
        proofBackedAmountCents: 61200000,
        proofBackedPercent: 100,
      },
    ],
  },
  payees: { landlordAndUtilityCount: 1, missingW9Count: 0 },
  households: [],
};

const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe('DisbursementsBorrowedData', () => {
  beforeEach(() => {
    mocks.getOverview.mockReset();
  });

  it('keeps model and overview null while loading, then exposes proofBackedFunds and paid requests when ready', async () => {
    let resolveOverview: (value: { data: DisbursementsOverview; error: null }) => void = () => {};
    mocks.getOverview.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveOverview = resolve;
        }),
    );

    const snapshots: DisbursementsBorrowedSnapshot[] = [];
    const props: Omit<DisbursementsBorrowedDataProps, 'children'> = {
      nonprofit: { id: 'np-liheap', name: 'Sierra Foothills Community Action' },
      actorUserId: 'u-marisol',
      teamDisplayNamesById: {
        'u-marisol': 'Marisol Ortega',
        'u-daniel': 'Daniel Kim',
      },
    };

    render(
      <QueryClientProvider client={makeClient()}>
        <DisbursementsBorrowedData {...props}>
          {(snapshot) => {
            snapshots.push(snapshot);
            return (
              <div data-testid="borrowed-state">
                {snapshot.state}:{snapshot.model?.proofBackedFunds[0]?.fundName ?? 'none'}:
                {snapshot.overview?.requests.length ?? 0}
              </div>
            );
          }}
        </DisbursementsBorrowedData>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('borrowed-state')).toHaveTextContent('loading:none:0');
    expect(snapshots[0]?.model).toBeNull();
    expect(snapshots[0]?.overview).toBeNull();

    await act(async () => {
      resolveOverview({ data: sampleOverview, error: null });
    });

    await waitFor(() =>
      expect(screen.getByTestId('borrowed-state')).toHaveTextContent('ready:LIHEAP fund:1'),
    );

    const latest = snapshots[snapshots.length - 1];
    expect(latest?.state).toBe('ready');
    expect(latest?.errorMessage).toBeNull();
    expect(latest?.model?.proofBackedFunds[0]).toEqual(
      expect.objectContaining({
        fundId: 'fund-liheap',
        fundName: 'LIHEAP fund',
        spentDollars: 612000,
        awardDollars: 1100000,
      }),
    );
    expect(latest?.model?.approvalTrailRows[0]?.initialsChain).toBe('MO -> DK');
    expect(latest?.overview?.requests[0]).toEqual(
      expect.objectContaining({
        id: 'P-0219',
        status: 'paid',
        receiptId: 'rec-219',
        requestedBy: 'u-marisol',
        approvedBy: 'u-daniel',
      }),
    );
  });

  it('exposes error state with null data and recovers when retry is called', async () => {
    mocks.getOverview
      .mockResolvedValueOnce({ data: null, error: { message: 'Disbursements offline' } })
      .mockResolvedValueOnce({ data: sampleOverview, error: null });

    let latestSnapshot: DisbursementsBorrowedSnapshot | null = null;

    render(
      <QueryClientProvider client={makeClient()}>
        <DisbursementsBorrowedData
          nonprofit={{ id: 'np-liheap', name: 'Sierra Foothills Community Action' }}
        >
          {(snapshot) => {
            latestSnapshot = snapshot;
            return (
              <div data-testid="borrowed-error-state">
                {snapshot.state}:{snapshot.errorMessage ?? 'ok'}
              </div>
            );
          }}
        </DisbursementsBorrowedData>
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('borrowed-error-state')).toHaveTextContent(
        'error:Disbursements offline',
      ),
    );
    expect(latestSnapshot?.model).toBeNull();
    expect(latestSnapshot?.overview).toBeNull();

    await act(async () => {
      await latestSnapshot?.retry();
    });

    await waitFor(() =>
      expect(screen.getByTestId('borrowed-error-state')).toHaveTextContent('ready:ok'),
    );
    expect(latestSnapshot?.model?.proofBackedFunds).toHaveLength(1);
    expect(latestSnapshot?.overview?.requests).toHaveLength(1);
  });

  it('loads DisbursementsBorrowedData lazily through the financials barrel', async () => {
    const mod = await loadDisbursementsBorrowedData();
    expect(mod.DisbursementsBorrowedData).toBe(DisbursementsBorrowedData);
  });
});
