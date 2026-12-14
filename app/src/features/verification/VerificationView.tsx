import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { PhoneVerifyDialog } from './components/PhoneVerifyDialog';
import { EligibilityVerificationGrid } from './eligibility-grid/EligibilityVerificationGrid';
import { ComplianceCardPage } from './grid/ComplianceCardPage';
import { VERIFICATION_ROOT_PROPS } from './theme';

export type VerificationLens = 'compliance' | 'eligibility';

/**
 * Kept as a public prop shape exported from the feature barrel.
 */
export type VerificationViewProps = {
  /** Full dashboard tab id, `verification` or `verification:<subTab>`. */
  routeTabId?: string | null;
};

function isEligibilityTab(tab: string | null | undefined): boolean {
  return (
    tab === 'verification:eligibility' || Boolean(tab?.startsWith('verification:eligibility:'))
  );
}

function resolveRequestedVerificationLens(
  routeTabId: string | null | undefined,
  searchTab: string | null | undefined,
  searchLens: string | null | undefined,
): VerificationLens | null {
  if (searchLens === 'eligibility' || isEligibilityTab(routeTabId) || isEligibilityTab(searchTab)) {
    return 'eligibility';
  }
  if (
    searchLens === 'compliance' ||
    (typeof routeTabId === 'string' &&
      routeTabId.startsWith('verification:') &&
      !isEligibilityTab(routeTabId))
  ) {
    return 'compliance';
  }
  return null;
}

const LENS_BAR_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  padding: '12px 24px 0',
};

const LENS_GROUP_STYLE: CSSProperties = {
  display: 'inline-flex',
  padding: '4px',
  borderRadius: '999px',
  background: 'var(--ml-glass-chrome-bg, rgba(255, 255, 255, 0.86))',
  border: '1px solid var(--ml-color-border-subtle, rgba(24, 24, 27, 0.09))',
  boxShadow: 'var(--ml-shadow-soft, 0 10px 28px rgba(9, 9, 11, 0.06))',
};

function lensPillStyle(active: boolean): CSSProperties {
  return {
    border: 0,
    font: 'inherit',
    fontSize: '13px',
    fontWeight: 700,
    padding: '6px 14px',
    borderRadius: '999px',
    cursor: 'pointer',
    color: active ? 'var(--ml-color-text-primary, #09090b)' : 'var(--ml-color-text-muted, #52525b)',
    background: active ? 'var(--ml-color-surface-card, #ffffff)' : 'transparent',
    boxShadow: active
      ? '0 1px 3px rgba(0, 0, 0, 0.14), 0 0 0 1px var(--ml-color-border-subtle, rgba(24, 24, 27, 0.09))'
      : 'none',
  };
}

/**
 * Workspace compliance surface (`D-2026-12-14a`). `ComplianceCardPage` is the default
 * primary view so organizational compliance obligations are never shadowed. When the
 * `verification.eligibility_grid` dark flag is enabled, composes `EligibilityVerificationGrid`
 * alongside `ComplianceCardPage` via a Morning-light segmented lens toggle and the
 * `verification:eligibility` sub-route. Preserves `?verifyPhone` deep-link handling.
 */
export function VerificationView({ routeTabId = null }: VerificationViewProps): JSX.Element {
  const { nonprofit } = useWorkspaceData();
  const { user } = useAuth() as { user?: { id?: string } | null };
  const { profile, fetchProfile } = useProfile();

  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : null;
  const orgName = typeof nonprofit?.name === 'string' ? nonprofit.name : 'Your organization';
  const actorUserId = typeof user?.id === 'string' ? user.id : null;

  const profilePhone =
    typeof (profile as Record<string, unknown> | null)?.phone === 'string'
      ? ((profile as Record<string, unknown>).phone as string)
      : typeof (profile as Record<string, unknown> | null)?.phone_number === 'string'
        ? ((profile as Record<string, unknown>).phone_number as string)
        : null;
  const phoneVerified = Boolean(
    typeof profile?.phone_verified_at === 'string' && profile.phone_verified_at.length > 0,
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const verifyPhoneParam = searchParams.get('verifyPhone')?.trim() || null;
  const searchTab = searchParams.get('tab');
  const searchLens = searchParams.get('lens');
  const autoOpenedVerifyPhoneRef = useRef<string | null>(null);
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);

  const requestedLens = resolveRequestedVerificationLens(routeTabId, searchTab, searchLens);
  const [selectedLens, setSelectedLens] = useState<VerificationLens>(
    () => requestedLens ?? 'compliance',
  );
  const routeSig = `${routeTabId ?? ''}|${searchTab ?? ''}|${searchLens ?? ''}`;
  const lastRouteSigRef = useRef(routeSig);

  useEffect(() => {
    if (lastRouteSigRef.current === routeSig) return;
    lastRouteSigRef.current = routeSig;
    if (requestedLens) {
      setSelectedLens(requestedLens);
    }
  }, [requestedLens, routeSig]);

  useEffect(() => {
    if (!verifyPhoneParam || phoneVerified) return;
    if (autoOpenedVerifyPhoneRef.current === verifyPhoneParam) return;
    autoOpenedVerifyPhoneRef.current = verifyPhoneParam;
    setPhoneDialogOpen(true);
  }, [verifyPhoneParam, phoneVerified]);

  const handlePhoneVerified = useCallback(() => {
    if (actorUserId) void fetchProfile(actorUserId);
  }, [actorUserId, fetchProfile]);

  const handleSelectCompliance = useCallback(() => {
    setSelectedLens('compliance');
    if (!isEligibilityTab(searchTab) && searchLens !== 'eligibility') return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (isEligibilityTab(next.get('tab'))) {
          next.set('tab', 'verification');
        }
        if (next.get('lens') === 'eligibility') {
          next.delete('lens');
        }
        return next;
      },
      { replace: true },
    );
  }, [searchLens, searchTab, setSearchParams]);

  const eligibilityGrid = useOrgFeatureFlag('verification.eligibility_grid', nonprofitId);

  const phoneDialog = (
    <PhoneVerifyDialog
      isOpen={phoneDialogOpen}
      onClose={() => setPhoneDialogOpen(false)}
      initialPhone={verifyPhoneParam ?? profilePhone}
      onVerified={handlePhoneVerified}
    />
  );

  if (nonprofitId === 'unclaimed-user-dashboard') {
    return (
      <div
        {...VERIFICATION_ROOT_PROPS}
        role="status"
        aria-busy="true"
        aria-label="Loading Compliance cards"
      >
        <span className="sr-only">Loading Compliance cards</span>
      </div>
    );
  }

  const eligibilityEnabled = Boolean(eligibilityGrid && nonprofitId);
  const activeLens: VerificationLens = eligibilityEnabled ? selectedLens : 'compliance';

  return (
    <div {...VERIFICATION_ROOT_PROPS} style={{ display: 'contents' }}>
      {eligibilityEnabled ? (
        <div style={LENS_BAR_STYLE}>
          <div
            role="group"
            aria-label="Compliance view"
            data-testid="verification-lens-toggle"
            style={LENS_GROUP_STYLE}
          >
            <button
              type="button"
              data-testid="verification-lens-compliance"
              aria-pressed={activeLens === 'compliance'}
              style={lensPillStyle(activeLens === 'compliance')}
              onClick={handleSelectCompliance}
            >
              Organization compliance
            </button>
            <button
              type="button"
              data-testid="verification-lens-eligibility"
              aria-pressed={activeLens === 'eligibility'}
              style={lensPillStyle(activeLens === 'eligibility')}
              onClick={() => setSelectedLens('eligibility')}
            >
              Aid eligibility
            </button>
          </div>
        </div>
      ) : null}

      {activeLens === 'eligibility' && nonprofitId ? (
        <EligibilityVerificationGrid nonprofitId={nonprofitId} actorUserId={actorUserId} />
      ) : (
        <ComplianceCardPage routeTabId={routeTabId} orgName={orgName} />
      )}
      {phoneDialog}
    </div>
  );
}
