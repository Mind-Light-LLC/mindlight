import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createLocalCardLayoutStore } from '@features/widgets';
import DisbursementsCardPage, { DISBURSEMENT_CARD_MODULES } from './DisbursementsCardPage';
import type { DisbursementsDataContextValue } from './DisbursementsDataContext';
import type { DisbursementsSurfaceModel } from './disbursementsProjection';

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-finance' } }),
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: 'np-1', name: 'Test Org' },
    team: [],
    isOwner: true,
    canManageOrganizationSettings: true,
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    userRole: 'finance',
    isPlatformAdmin: false,
    isDemoMode: false,
    isWorkspaceReadOnly: false,
  }),
}));

const sampleModel: DisbursementsSurfaceModel = {
  freshnessLabel: 'Bank synced Nov 26, 2026',
  hasAnyRequests: true,
  stagedDollars: 2400,
  stagedCount: 2,
  blockedCount: 1,
  readyCount: 1,
  requestRows: [
    {
      id: 'req-1',
      payeeName: 'Oak Properties',
      residentLabel: 'Confidential household',
      payeeForResident: 'Oak Properties for Confidential household',
      amountCents: 150000,
      amountFormatted: '$1,500',
      fundName: 'CalWORKs Housing',
      status: 'submitted',
      lockState: 'ready',
      lockChipLabel: 'Ready',
      proofOrBlockText: 'Proof valid through May 15, 2027',
      blockingReasons: [],
      requestedBy: 'u-worker',
      requesterInitials: 'CW',
      selfApprovalBlocked: false,
      canRelease: true,
      releaseBlockedReason: null,
    },
    {
      id: 'req-2',
      payeeName: 'PG&E',
      residentLabel: 'Rivera',
      payeeForResident: 'PG&E for Rivera',
      amountCents: 90000,
      amountFormatted: '$900',
      fundName: 'Utility Relief',
      status: 'submitted',
      lockState: 'blocked',
      lockChipLabel: 'Blocked',
      proofOrBlockText: 'Missing payee W-9',
      blockingReasons: ['missing_payee_w9'],
      requestedBy: 'u-worker',
      requesterInitials: 'CW',
      selfApprovalBlocked: false,
      canRelease: false,
      releaseBlockedReason: 'Blocked: Missing payee W-9',
    },
  ],
  allStagedRequestRows: [],
  proofBackedFunds: [
    {
      fundId: 'fund-1',
      fundName: 'CalWORKs Housing',
      spentDollars: 15000,
      awardDollars: 50000,
      spentPercent: 30,
      proofBackedPercent: 100,
    },
  ],
  totalRestrictedFunds: 1,
  clawbackDollars: 900,
  clawbackPaymentCount: 1,
  fundBurnSpentPercent: 30,
  fundBurnPeriodPercent: 40,
  verifiedHouseholdsCount: 5,
  waitingCount: 2,
  waitingDollars: 2400,
  waitingReadyCount: 1,
  waitingSelfBlockedCount: 0,
  landlordAndUtilityCount: 2,
  missingW9Count: 1,
  bankAndBooksRows: [
    { key: 'bank', label: 'Bank feed', connected: true, syncLabel: 'Synced Nov 26, 2026' },
    { key: 'books', label: 'Books', connected: true, syncLabel: 'Connected' },
  ],
  runwayMonths: 5.5,
  runwayUnrestrictedDollars: 55000,
  runwayNote: 'Restricted funds not counted',
  approvalTrailRows: [
    {
      id: 'ap-1',
      amountFormatted: '$1,200',
      payeeName: 'Bay Rentals',
      residentLabel: 'Confidential household',
      requesterName: 'Caseworker',
      approverName: 'Finance approver',
      initialsChain: 'ST -> ST',
      dateLabel: 'Nov 24, 2026',
      approvedAtIso: '2026-11-24T12:00:00Z',
    },
  ],
  totalApprovalTrailCount: 1,
  nextDrawdownDollars: 15000,
  nextDrawdownDueLabel: 'Jun 30, 2027',
  nextDrawdownReceiptCount: 8,
  nextDrawdownExcludedCount: 0,
  nextDrawdownHashes: ['hash-abc'],
};

describe('DisbursementsCardPage', () => {
  it('registers all 10 contract cards and renders Bank sync freshness, Arrange, and Review payments', async () => {
    expect(DISBURSEMENT_CARD_MODULES).toHaveLength(10);
    const openReviewModal = vi.fn();
    const dataValue: DisbursementsDataContextValue = {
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
      openReviewModal,
      closeReviewModal: vi.fn(),
      openDrawdownModal: vi.fn(),
      closeDrawdownModal: vi.fn(),
      retry: vi.fn(),
      approveRequest: vi.fn(),
    };

    render(
      <MemoryRouter>
        <DisbursementsCardPage
          nonprofit={{ id: 'np-1', name: 'Test Org' }}
          store={createLocalCardLayoutStore()}
          dataValue={dataValue}
        />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Bank synced Nov 26, 2026')).toBeInTheDocument();
      expect(screen.getByTestId('grid-arrange')).toBeInTheDocument();
    });
    const reviewBtn = screen.getByTestId('disbursements-review-payments-btn');
    expect(reviewBtn).toHaveTextContent('Review payments');

    // Verify all 10 contract card titles appear on the page
    for (const title of [
      'Client disbursement requests',
      'Proof-backed funds',
      'At clawback risk',
      'Fund burn',
      'Waiting on you',
      'Payees',
      'Bank and books',
      'Runway',
      'Approval trail',
      'Next drawdown',
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }

    fireEvent.click(reviewBtn);
    expect(openReviewModal).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open Payees' }));
    await waitFor(() => expect(screen.getByTestId('expanded-stencil-layer')).toBeInTheDocument());
    expect(screen.getByText('2 landlord and utility payees')).toBeInTheDocument();
  });
});
