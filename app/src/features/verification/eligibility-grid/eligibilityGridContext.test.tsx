import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  type EligibilityReceipt,
  type VerificationOverview,
} from '@api/domains/eligibilityVerification';
import { EligibilityGridProvider, useEligibilityGrid } from './eligibilityGridContext';

const getOverviewMock = vi.fn();
const approveReceiptMock = vi.fn();

vi.mock('@api/domains/eligibilityVerification', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api/domains/eligibilityVerification')>();
  return {
    ...actual,
    getVerificationOverview: (...args: unknown[]) => getOverviewMock(...args),
    approveEligibilityReceipt: (...args: unknown[]) => approveReceiptMock(...args),
  };
});

const RECEIPT: EligibilityReceipt = {
  id: 'rec-pending',
  nonprofitId: 'np-1',
  householdId: 'hh-1',
  householdName: 'Morales Household',
  householdRestricted: false,
  applicantPersonId: 'person-1',
  enrollmentId: null,
  programId: 'prog-1',
  programName: 'Housing Stability',
  consentId: 'con-1',
  incomeBand: '<=50% AMI',
  incomeBasis: 'ami',
  incomePercent: 45,
  householdSize: 3,
  assuranceTier: 1,
  source: 'bank',
  receiptHash: 'b'.repeat(64),
  status: 'pending',
  approvedBy: null,
  approvedAt: null,
  expiresAt: null,
  revokedAt: null,
  decisionReason: null,
  createdBy: 'staff-submitter',
  createdAt: '2026-11-20T09:00:00Z',
  updatedAt: '2026-11-20T09:00:00Z',
};

function makeOverview(receipts: EligibilityReceipt[] = [RECEIPT]): VerificationOverview {
  return {
    receipts,
    passes: [],
    consents: [],
    incomeLimits: [],
    documentRequests: [],
    households: [],
    queue: computeVerificationQueueSummary(receipts, []),
    assuranceTiers: computeAssuranceTierShares(receipts),
    expiringProofs: computeExpiringProofs(receipts, []),
    emergencyExceptions: computeEmergencyExceptions(receipts, []),
    walletPasses: computeWalletPassCounts([], [], []),
  };
}

function Probe() {
  const ctx = useEligibilityGrid();
  return (
    <div>
      <span data-testid="ctx-state">{ctx.state}</span>
      {ctx.actionError ? <span role="alert">{ctx.actionError}</span> : null}
      {ctx.actionNotice ? <span data-testid="ctx-notice">{ctx.actionNotice}</span> : null}
      <button type="button" onClick={() => void ctx.approveReceipt('rec-pending')}>
        Approve probe
      </button>
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('EligibilityGridProvider', () => {
  it('blocks self-approval before calling approveEligibilityReceipt', async () => {
    render(
      <EligibilityGridProvider
        nonprofitId="np-1"
        actorUserId="staff-submitter"
        canAct
        initialOverview={makeOverview()}
        onOpenSendLink={vi.fn()}
        onOpenCard={vi.fn()}
      >
        <Probe />
      </EligibilityGridProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Approve probe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A second named approver must approve an eligibility receipt you submitted.',
    );
    expect(approveReceiptMock).not.toHaveBeenCalled();
  });

  it('approves a pending receipt when a distinct second named approver acts', async () => {
    approveReceiptMock.mockResolvedValue({
      data: { ...RECEIPT, status: 'approved', approvedBy: 'supervisor-2' },
      error: null,
    });

    render(
      <EligibilityGridProvider
        nonprofitId="np-1"
        actorUserId="supervisor-2"
        canAct
        initialOverview={makeOverview()}
        onOpenSendLink={vi.fn()}
        onOpenCard={vi.fn()}
      >
        <Probe />
      </EligibilityGridProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Approve probe' }));
    await waitFor(() => expect(approveReceiptMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('ctx-notice')).toHaveTextContent(
      'Eligibility receipt approved and recorded with your name.',
    );
  });

  it('fetches overview from the API when initialOverview is omitted', async () => {
    getOverviewMock.mockResolvedValue({ data: makeOverview(), error: null });

    render(
      <EligibilityGridProvider
        nonprofitId="np-1"
        actorUserId="supervisor-2"
        canAct
        onOpenSendLink={vi.fn()}
        onOpenCard={vi.fn()}
      >
        <Probe />
      </EligibilityGridProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('ctx-state')).toHaveTextContent('ready'));
    expect(getOverviewMock).toHaveBeenCalledWith('np-1');
  });
});
