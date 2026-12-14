import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PHIL_OPEN_ISLAND_EVENT,
  PhilActionReviewModal,
  PhilCitationDrawer,
  PhilConnector2faModal,
  PhilConnectorCard,
  PhilCsvMappingModal,
  PhilUndoToastBar,
  PhilVolunteerWaiverModal,
  PhilWorkspaceSetupCard,
  isStagedActionStale,
  parseCitation,
  useStakeholderPhilBridge,
  validateVolunteerOnboardingSubmission,
  type StagedActionEnvelope,
} from '@features/phil';

const SAMPLE_ENVELOPE: StagedActionEnvelope = {
  id: 'act-hold-1',
  actionKind: 'board_allocation',
  title: 'Approve shift hold + $2,500 match',
  subtitle: 'Corporate CSR clearinghouse approval',
  beforeDiff: [{ label: 'Status', value: 'staged' }],
  afterDiff: [{ label: 'Status', value: 'approved ($2,500 released)' }],
  recordUpdatedAtIso: '2026-12-05T18:00:00.000Z',
  stagedAtIso: '2026-12-05T18:01:00.000Z',
  undoWindowSeconds: 30,
  citations: ['team_volunteer_shift_holds:hold-1'],
};

describe('useStakeholderPhilBridge', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('re-exports Phase 2 components and builds null-nonprofitId-safe Phil handoff signals', () => {
    expect(PhilActionReviewModal).toBeDefined();
    expect(PhilCitationDrawer).toBeDefined();
    expect(PhilVolunteerWaiverModal).toBeDefined();
    expect(PhilWorkspaceSetupCard).toBeDefined();
    expect(PhilConnectorCard).toBeDefined();
    expect(PhilConnector2faModal).toBeDefined();
    expect(PhilCsvMappingModal).toBeDefined();
    expect(PhilUndoToastBar).toBeDefined();
    expect(parseCitation('[donor:42]')).toEqual({ kind: 'donor', id: '42' });
    expect(isStagedActionStale(SAMPLE_ENVELOPE, '2026-12-05T18:05:00.000Z')).toBe(true);
    expect(
      validateVolunteerOnboardingSubmission({
        shiftId: 'shift-1',
        tshirtSize: 'M',
        dietaryPreference: 'none',
        emergencyContactName: 'Jordan Lee',
        emergencyContactPhone: '555-0102',
        isMinor: false,
        ab506Status: 'pending_live_scan',
        waiverTemplateVersion: '2026.1',
        waiverSignedAtIso: '2026-12-05T18:00:00.000Z',
        photoReleaseOptIn: true,
      }).ok,
    ).toBe(true);

    const islandSpy = vi.fn();
    window.addEventListener(PHIL_OPEN_ISLAND_EVENT, islandSpy);
    try {
      const { result } = renderHook(() =>
        useStakeholderPhilBridge({
          principalKind: 'corporate',
          principalId: 'corp-principal-99',
          nonprofitId: null,
          roleTier: 'admin',
          grantedScopes: ['csr:match', 'shifts:hold'],
        }),
      );

      expect(result.current.philRole).toBe('funder_verified');
      expect(result.current.envelope.nullNonprofitSafe).toBe(true);
      expect(result.current.envelope.workspaceScopeId).toBe('corp-principal-99');

      act(() => {
        result.current.askPhilFromStakeholderSurface(
          'Summarize our pending shift holds',
          'corporate_volunteer_holds',
        );
      });

      expect(islandSpy).toHaveBeenCalledTimes(1);
      const stored = JSON.parse(sessionStorage.getItem('mindlight_phil_handoff') ?? 'null') as {
        prompt: string;
        sourceContext: Record<string, unknown>;
      };
      expect(stored.prompt).toBe('Summarize our pending shift holds');
      expect(stored.sourceContext.viewer_principal_id).toBe('corp-principal-99');
    } finally {
      window.removeEventListener(PHIL_OPEN_ISLAND_EVENT, islandSpy);
    }
  });
});
