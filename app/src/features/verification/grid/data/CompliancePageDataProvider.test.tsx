import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('@api', () => ({ orgAssertionsApi: { listOrgRecordFacts: vi.fn() } }));
vi.mock('@contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('@contexts/UserProfileContext', () => ({ useProfile: vi.fn() }));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: vi.fn() }));
vi.mock('@contexts/WorkspaceDataContext', () => ({ useWorkspaceData: vi.fn() }));
vi.mock('../../compliance/useAwardReportObligations', () => ({
  useAwardReportObligations: vi.fn(),
  EMPTY_AWARD_REPORTS_SLICE: {
    read: { state: 'ready', error: null },
    applications: [],
    applicationMilestones: [],
    grantMilestones: [],
    grantRecords: [],
  },
}));
vi.mock('../../compliance/useCompliancePosture', () => ({ useCompliancePosture: vi.fn() }));
vi.mock('../../hooks/useVerificationSurfaceData', () => ({ useVerificationSurfaceData: vi.fn() }));

import { orgAssertionsApi } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { useAwardReportObligations } from '../../compliance/useAwardReportObligations';
import { useCompliancePosture } from '../../compliance/useCompliancePosture';
import { useVerificationSurfaceData } from '../../hooks/useVerificationSurfaceData';
import { CompliancePageDataProvider, useCompliancePageData } from './CompliancePageDataProvider';
import { compliancePageFixture, fixtureFact } from './compliancePageFixture';

const fixture = compliancePageFixture();
const NONPROFIT = { id: 'np-1', name: 'Harbor Civic Arts' };
const refresh = vi.fn();
const reloadAwards = vi.fn();
const listFacts = vi.mocked(orgAssertionsApi.listOrgRecordFacts);

function mockHooks(
  options: {
    gate?: boolean;
    postureLoading?: boolean;
    noPosture?: boolean;
    presenceFailed?: boolean;
  } = {},
) {
  vi.mocked(useWorkspaceData).mockReturnValue({
    nonprofit: NONPROFIT,
    canManageOrganizationSettings: true,
  } as unknown as ReturnType<typeof useWorkspaceData>);
  vi.mocked(useWorkspace).mockReturnValue({
    isDemoMode: false,
    isWorkspaceReadOnly: false,
    orgRecordModelV2Enabled: options.gate === true,
  } as unknown as ReturnType<typeof useWorkspace>);
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'user-1', email: 'ana@example.org', email_confirmed_at: '2026-10-01' },
  } as unknown as ReturnType<typeof useAuth>);
  vi.mocked(useProfile).mockReturnValue({
    profile: { full_name: 'Ana Ruiz', phone: '555-0100', phone_verified_at: null },
  } as unknown as ReturnType<typeof useProfile>);
  vi.mocked(useVerificationSurfaceData).mockReturnValue({
    model: fixture.model,
    mapPresence: null,
    loading: false,
    presenceFailed: options.presenceFailed === true,
  } as unknown as ReturnType<typeof useVerificationSurfaceData>);
  vi.mocked(useCompliancePosture).mockReturnValue({
    posture: options.noPosture || options.postureLoading ? null : fixture.posture,
    loading: options.postureLoading === true,
    unreadableSources: ['grants'],
    refresh,
  } as unknown as ReturnType<typeof useCompliancePosture>);
  vi.mocked(useAwardReportObligations).mockReturnValue({
    slice: {
      read: { state: 'ready', error: null },
      applications: [],
      applicationMilestones: [],
      grantMilestones: [],
      grantRecords: [],
    },
    reload: reloadAwards,
  });
}

function renderPage() {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <CompliancePageDataProvider>{children}</CompliancePageDataProvider>
  );
  return renderHook(() => useCompliancePageData(), { wrapper });
}

describe('CompliancePageDataProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listFacts.mockResolvedValue({ data: [], error: null });
  });

  it('reads through the hooks the tabs call today, once, and writes nothing', () => {
    mockHooks();
    const { result } = renderPage();
    expect(useVerificationSurfaceData).toHaveBeenCalledWith(NONPROFIT);
    expect(useCompliancePosture).toHaveBeenCalledWith(NONPROFIT, {
      userId: 'user-1',
      displayName: 'Ana Ruiz',
    });
    expect(result.current).toMatchObject({
      nonprofitId: 'np-1',
      nonprofit: NONPROFIT,
      identity: { emailVerified: true, phone: '555-0100', phoneVerified: false },
      orgVerified: false,
      posture: fixture.posture,
      unreadableSources: ['grants'],
      canAct: true,
    });
    expect(result.current.reads.obligations.state).toBe('ready');
    expect(result.current.reads.listing.state).toBe('ready');
    expect(result.current.bodies?.posture.refresh).toBe(refresh);
  });

  it('never reads the organization record while the record model is dark', () => {
    mockHooks({ gate: false });
    const { result } = renderPage();
    expect(listFacts).not.toHaveBeenCalled();
    expect(result.current.orgRecordVisible).toBe(false);
    expect(result.current.orgFacts).toEqual([]);
    expect(result.current.reads.orgRecord.state).toBe('ready');
  });

  it('reads the record once with the gate on, and tells empty from failed', async () => {
    mockHooks({ gate: true });
    const row = fixtureFact('identity.legal_form', 'US-CA:public_benefit_corp');
    listFacts.mockResolvedValueOnce({ data: [row], error: null });
    const { result } = renderPage();
    expect(result.current.reads.orgRecord.state).toBe('loading');
    await waitFor(() => expect(result.current.reads.orgRecord.state).toBe('ready'));
    expect(listFacts).toHaveBeenCalledTimes(1);
    expect(listFacts).toHaveBeenCalledWith('np-1');
    expect(result.current.orgFacts).toEqual([row]);

    listFacts.mockResolvedValueOnce({ data: null, error: new Error('RLS said no') });
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.reads.orgRecord.state).toBe('failed'));
    expect(result.current.reads.orgRecord.error).toBe('RLS said no');
    expect(refresh).toHaveBeenCalledTimes(1);

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.reads.orgRecord.state).toBe('ready'));
    expect(listFacts).toHaveBeenCalledTimes(3);
  });

  it('gives each read its own state', () => {
    mockHooks({ postureLoading: true, presenceFailed: true });
    const loading = renderPage().result.current.reads;
    expect(loading.obligations.state).toBe('loading');
    expect(loading.listing).toEqual({
      state: 'failed',
      error: 'Could not check the public listing.',
    });
    mockHooks({ noPosture: true });
    expect(renderPage().result.current.reads.obligations.state).toBe('failed');
  });
});
