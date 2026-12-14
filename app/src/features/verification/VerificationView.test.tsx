import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '@components/ui/Toast';
import { VerificationView } from './VerificationView';
import { normalizeE164Phone } from './components/PhoneVerifyDialog';

const eligibilityGridFlagMock = vi.fn((): boolean => false);
const eligibilityOverviewMock = vi.fn();
const workspaceDataMock = vi.fn();
const authMock = vi.fn();
const profileMock = vi.fn();

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) =>
    key === 'verification.eligibility_grid' ? eligibilityGridFlagMock() : false,
}));

vi.mock('@api/domains/eligibilityVerification', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api/domains/eligibilityVerification')>();
  return {
    ...actual,
    getVerificationOverview: (...args: unknown[]) => eligibilityOverviewMock(...args),
  };
});

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => workspaceDataMock(),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    userRole: 'owner',
    isDemoMode: false,
    isWorkspaceReadOnly: false,
    orgRecordModelV2Enabled: true,
    expandedStencilV8Enabled: true,
    setDashboardTab: vi.fn(),
  }),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => authMock(),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => profileMock(),
}));

vi.mock('./hooks/useVerificationSurfaceData', () => ({
  useVerificationSurfaceData: () => ({
    model: {
      status: 'fully_verified',
      publicVisibility: { enabled: true, reasons: [] },
      donations: { enabled: true, reasons: [] },
    },
    einDigits: '123456789',
    attestations: [],
    signingKey: null,
    attestationsFailed: false,
    presenceFailed: false,
    loading: false,
    mapPresence: { is_published: true },
  }),
}));

vi.mock('./compliance/useCompliancePosture', () => ({
  useCompliancePosture: () => ({
    posture: {
      jurisdiction: 'US-CA',
      evaluatedAt: '2026-06-01T00:00:00Z',
      obligations: [],
      summary: { met: 0, atRisk: 0, unmet: 0, unknown: 0, notApplicable: 0 },
    },
    loading: false,
    unreadableSources: [],
    attest: vi.fn().mockResolvedValue({ error: null }),
    attesting: null,
    refresh: vi.fn(),
  }),
}));

vi.mock('./compliance/useAwardReportObligations', () => ({
  useAwardReportObligations: () => ({
    slice: {
      read: { state: 'ready', error: null },
      applications: [],
      applicationMilestones: [],
      grantMilestones: [],
      grantRecords: [],
    },
    reload: vi.fn(),
  }),
}));

function renderView(initialUrl = '/?tab=verification', routeTabId?: string | null) {
  return render(
    <MemoryRouter initialEntries={[initialUrl]}>
      <ToastProvider>
        <VerificationView routeTabId={routeTabId} />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  eligibilityGridFlagMock.mockReturnValue(false);
  eligibilityOverviewMock.mockResolvedValue({
    data: {
      receipts: [],
      passes: [],
      consents: [],
      incomeLimits: [],
      documentRequests: [],
      households: [],
      queue: { readyToApproveCount: 0, waitingOnResidentCount: 0, totalQueueCount: 0 },
      assuranceTiers: {
        verifiedHouseholds: 0,
        tier1Source: 0,
        tier1SourceCount: 0,
        tier2Documents: 0,
        tier2DocumentsCount: 0,
        tier3SelfAttested: 0,
        tier3SelfAttestedCount: 0,
      },
      expiringProofs: {
        expiringIn14DaysCount: 0,
        renewalTextsSentCount: 0,
        renewedCount: 0,
        receipts: [],
      },
      emergencyExceptions: { openCount: 0, overdueCount: 0, items: [] },
      walletPasses: {
        apple: 0,
        google: 0,
        link: 0,
        totalActive: 0,
        partnerReusesThisMonth: 0,
      },
    },
    error: null,
  });
  workspaceDataMock.mockReturnValue({
    nonprofit: { id: 'np-1', name: 'River Care', jurisdiction_code: 'US', state: 'CA' },
    user: { id: 'u-1' },
    profile: { user_type: 'nonprofit_admin' },
    team: [],
    refresh: vi.fn(),
    isOwner: true,
    canManageOrganizationSettings: true,
  });
  authMock.mockReturnValue({
    user: { id: 'u-1', email: 'ana@rivercare.org', email_confirmed_at: '2026-01-01T00:00:00Z' },
  });
  profileMock.mockReturnValue({
    profile: { phone: '+14155550100', phone_verified_at: '2026-01-01T00:00:00Z' },
    fetchProfile: vi.fn(),
  });
});

describe('VerificationView', () => {
  it('renders ComplianceCardPage directly by default without lens toggle when verification.eligibility_grid is off', () => {
    renderView();
    expect(screen.getByTestId('compliance-card-page')).toBeInTheDocument();
    expect(screen.queryByTestId('verification-lens-toggle')).toBeNull();
  });

  it('keeps ComplianceCardPage primary by default when verification.eligibility_grid is enabled and composes EligibilityVerificationGrid via lens toggle', async () => {
    eligibilityGridFlagMock.mockReturnValue(true);
    renderView();
    expect(screen.getByTestId('compliance-card-page')).toBeInTheDocument();
    expect(screen.getByTestId('verification-lens-toggle')).toBeInTheDocument();
    expect(screen.getByTestId('verification-lens-compliance')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByTestId('eligibility-verification-grid')).toBeNull();

    fireEvent.click(screen.getByTestId('verification-lens-eligibility'));
    await waitFor(() => {
      expect(screen.getByTestId('eligibility-verification-grid')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('compliance-card-page')).toBeNull();

    fireEvent.click(screen.getByTestId('verification-lens-compliance'));
    expect(screen.getByTestId('compliance-card-page')).toBeInTheDocument();
    expect(screen.queryByTestId('eligibility-verification-grid')).toBeNull();
  });

  it('opens EligibilityVerificationGrid directly on verification:eligibility sub-route only when verification.eligibility_grid is enabled', async () => {
    const gatedOff = renderView('/?tab=verification:eligibility');
    expect(screen.getByTestId('compliance-card-page')).toBeInTheDocument();
    expect(screen.queryByTestId('eligibility-verification-grid')).toBeNull();
    gatedOff.unmount();

    eligibilityGridFlagMock.mockReturnValue(true);
    renderView('/?tab=verification:eligibility');
    await waitFor(() => {
      expect(screen.getByTestId('eligibility-verification-grid')).toBeInTheDocument();
    });
    expect(screen.queryByTestId('compliance-card-page')).toBeNull();
  });

  it('renders a loading status for unclaimed-user-dashboard', () => {
    workspaceDataMock.mockReturnValue({
      nonprofit: { id: 'unclaimed-user-dashboard', name: 'Unclaimed' },
      team: [],
      refresh: vi.fn(),
      isOwner: false,
      canManageOrganizationSettings: false,
    });
    renderView();
    expect(screen.getByLabelText('Loading Compliance cards')).toHaveAttribute('aria-busy', 'true');
  });

  it('normalizes 10-digit US phone numbers to E.164', () => {
    expect(normalizeE164Phone('(415) 555-0100')).toBe('+14155550100');
  });
});
