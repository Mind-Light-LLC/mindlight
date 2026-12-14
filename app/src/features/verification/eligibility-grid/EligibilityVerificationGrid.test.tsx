import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { createLocalCardLayoutStore } from '@features/widgets';
import {
  computeAssuranceTierShares,
  computeEmergencyExceptions,
  computeExpiringProofs,
  computeVerificationQueueSummary,
  computeWalletPassCounts,
  type VerificationOverview,
} from '@api/domains/eligibilityVerification';
import { EligibilityVerificationGrid } from './EligibilityVerificationGrid';

const stageLinkMock = vi.fn();
const approveReceiptMock = vi.fn();

vi.mock('@api/domains/eligibilityVerification', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api/domains/eligibilityVerification')>();
  return {
    ...actual,
    stageVerificationLinkRequest: (...args: unknown[]) => stageLinkMock(...args),
    approveEligibilityReceipt: (...args: unknown[]) => approveReceiptMock(...args),
  };
});

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: 'np-1', name: 'Bay Area Safety Net' },
    team: [{ user_id: 'staff-1', role: 'case_manager' }],
    canManageOrganizationSettings: true,
    isOwner: false,
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    userRole: 'case_manager',
    isDemoMode: false,
    isWorkspaceReadOnly: false,
  }),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'staff-1' } }),
}));

function buildOverview(): VerificationOverview {
  const now = new Date('2026-11-20T12:00:00Z');
  const households = [
    {
      id: 'hh-1',
      nonprofitId: 'np-1',
      displayName: 'Delgado Household',
      headPersonId: 'person-1',
      declaredSize: 3,
      city: 'Oakland',
      state: 'CA',
      postalCode: '94612',
      restricted: false,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
    {
      id: 'hh-secret',
      nonprofitId: 'np-1',
      displayName: 'Hidden Confidential Case',
      headPersonId: 'person-secret',
      declaredSize: 2,
      city: 'Oakland',
      state: 'CA',
      postalCode: '94612',
      restricted: true,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
  ];
  const receipts = [
    {
      id: 'rec-self',
      nonprofitId: 'np-1',
      householdId: 'hh-1',
      householdName: 'Delgado Household',
      householdRestricted: false,
      applicantPersonId: 'person-1',
      enrollmentId: null,
      programId: 'prog-1',
      programName: 'Housing Assistance',
      consentId: 'c-1',
      incomeBand: '$51,900 <=50% AMI',
      incomeBasis: 'ami' as const,
      incomePercent: 44,
      householdSize: 3,
      assuranceTier: 1 as const,
      source: 'bank' as const,
      receiptHash: 'e'.repeat(64),
      status: 'pending' as const,
      approvedBy: null,
      approvedAt: null,
      expiresAt: null,
      revokedAt: null,
      decisionReason: null,
      createdBy: 'staff-1',
      createdAt: '2026-11-20T08:00:00Z',
      updatedAt: '2026-11-20T08:00:00Z',
    },
    {
      id: 'rec-secret',
      nonprofitId: 'np-1',
      householdId: 'hh-secret',
      householdName: 'Hidden Confidential Case',
      householdRestricted: true,
      applicantPersonId: 'person-secret',
      enrollmentId: null,
      programId: 'prog-1',
      programName: 'Housing Assistance',
      consentId: 'c-2',
      incomeBand: '<=30% AMI',
      incomeBasis: 'ami' as const,
      incomePercent: 20,
      householdSize: 2,
      assuranceTier: 1 as const,
      source: 'bank' as const,
      receiptHash: 'f'.repeat(64),
      status: 'pending' as const,
      approvedBy: null,
      approvedAt: null,
      expiresAt: null,
      revokedAt: null,
      decisionReason: null,
      createdBy: 'staff-2',
      createdAt: '2026-11-20T08:00:00Z',
      updatedAt: '2026-11-20T08:00:00Z',
    },
  ];
  return {
    receipts,
    passes: [],
    consents: [],
    incomeLimits: [],
    documentRequests: [],
    households,
    queue: computeVerificationQueueSummary(receipts, [], now),
    assuranceTiers: computeAssuranceTierShares(receipts, now),
    expiringProofs: computeExpiringProofs(receipts, [], now),
    emergencyExceptions: computeEmergencyExceptions(receipts, households, now),
    walletPasses: computeWalletPassCounts([], households, [], now),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe('EligibilityVerificationGrid', () => {
  it('renders all 9 contract cards on teal #0f766e chrome, hides non-assigned confidential cases, and enforces never_shows', async () => {
    stageLinkMock.mockResolvedValue({ data: { id: 'req-99' }, error: null });

    const { container } = render(
      <MemoryRouter>
        <EligibilityVerificationGrid
          nonprofitId="np-1"
          actorUserId="staff-1"
          initialOverview={buildOverview()}
          store={createLocalCardLayoutStore()}
        />
      </MemoryRouter>,
    );

    const root = await screen.findByTestId('eligibility-verification-grid');
    expect(root).toHaveAttribute('data-accent', '#0f766e');
    await screen.findByRole('button', { name: 'Arrange' });

    expect(screen.getByRole('heading', { name: 'Verification' })).toBeInTheDocument();
    expect(screen.getByText('Sources checked freshness')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send verification link' })).toBeInTheDocument();

    const expectedCardTitles = [
      'Verification queue',
      'Waiting for approval',
      'Assurance tiers',
      'Program rule packs',
      'Eligibility passes',
      'Expiring proofs',
      'Emergency exceptions',
      'Sources',
      'What we keep',
    ];
    for (const title of expectedCardTitles) {
      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    }

    expect(screen.queryByText('Hidden Confidential Case')).not.toBeInTheDocument();
    expect(container.textContent).not.toContain('$51,900');

    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Delgado Household/i }));
    const queueLayer = await screen.findByTestId('expanded-stencil-layer');
    expect(within(queueLayer).getByTestId('expanded-action-queue')).toBeInTheDocument();
    expect(within(queueLayer).getByText('Delgado Household')).toBeInTheDocument();
    fireEvent.click(within(queueLayer).getByRole('button', { name: 'Approve' }));
    const confirmGroup = await within(queueLayer).findByRole('group', {
      name: /Approve eligibility receipt for Delgado Household/i,
    });
    fireEvent.click(within(confirmGroup).getByRole('button', { name: 'Approve receipt' }));
    expect(
      await within(queueLayer).findByText(
        'A second named approver must approve an eligibility receipt you submitted.',
      ),
    ).toBeInTheDocument();
    expect(approveReceiptMock).not.toHaveBeenCalled();

    fireEvent.click(
      within(queueLayer).getByRole('button', { name: /Collapse Verification queue/i }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId('expanded-stencil-layer')).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Send verification link' }));
    expect(screen.getByRole('dialog', { name: /Send verification link/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Stage verification link' }));
    await waitFor(() => expect(stageLinkMock).toHaveBeenCalledTimes(1));
  });
});
