import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useNavigate } from 'react-router';
import { nonprofitIntakeApi, onboardingRecoveryApi } from '@api';
import { useProfile } from '@contexts/UserProfileContext';
import { OrgLogo } from '@components/ui';
import WorkspaceQuote from './WorkspaceQuote';
import { dashboardPathFor } from '@lib/dashboardPathFor';
import { trackEvent } from '@lib/monitoring';
import {
  bodyStyle,
  cardStyle,
  columnStyle,
  ctaColumnStyle,
  eyebrowStyle,
  headlineStyle,
  keyframesCss,
  logoFrameStyle,
  logoImgStyle,
  monogramStyle,
  orgNameStyle,
  pageStyle,
  primaryCtaStyle,
  secondaryCtaStyle,
  signedInBoxStyle,
  skeletonLogoStyle,
  skeletonNameStyle,
} from './workspaceAccessPendingStyles';

type PendingNavState = {
  nonprofitId?: string | null;
  nonprofitName?: string | null;
  logoUrl?: string | null;
};

type ApprovalReceipt = Awaited<ReturnType<typeof onboardingRecoveryApi.latestReceipt>>['data'];

type PendingProfile = {
  full_name?: string | null;
  email?: string | null;
  workspaceAccess?: {
    nonprofitId?: string | null;
    pendingNonprofitId?: string | null;
    nonprofitName?: string | null;
    invitationRole?: string | null;
  } | null;
} | null;

const WorkspaceAccessPendingPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, fetchProfile } = useProfile() as {
    profile: PendingProfile;
    fetchProfile: (
      uid?: string | null,
      options?: { silent?: boolean },
    ) => Promise<Record<string, unknown> | null>;
  };

  const navState = (location.state ?? null) as PendingNavState | null;
  const workspaceAccess = profile?.workspaceAccess ?? null;

  const nonprofitId = useMemo(() => {
    const fromQuery = new URLSearchParams(location.search).get('nonprofitId');
    return (
      navState?.nonprofitId ||
      fromQuery ||
      workspaceAccess?.pendingNonprofitId ||
      workspaceAccess?.nonprofitId ||
      null
    );
  }, [location.search, navState?.nonprofitId, workspaceAccess]);

  const seedName = navState?.nonprofitName || workspaceAccess?.nonprofitName || null;
  const seedLogo = navState?.logoUrl ?? null;

  const [fetched, setFetched] = useState<{ name: string; logoUrl: string | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [receipt, setReceipt] = useState<ApprovalReceipt>(null);

  const refreshAccess = useCallback(async () => {
    setRefreshing(true);
    setStatusError('');
    try {
      const latest = await fetchProfile(undefined, { silent: true });
      const latestAccess = latest?.workspaceAccess as
        { nonprofitId?: string | null; pendingNonprofitId?: string | null } | undefined;
      const activeId =
        (typeof latest?.nonprofit_id === 'string' ? latest.nonprofit_id : null) ||
        latestAccess?.nonprofitId ||
        null;
      if (activeId && (!nonprofitId || activeId === nonprofitId)) {
        trackEvent('onboarding_access_approved', { nonprofit_id: activeId });
        navigate(dashboardPathFor(activeId), { replace: true });
        return;
      }
      const receiptResult = await onboardingRecoveryApi.latestReceipt(nonprofitId);
      if (receiptResult.error) {
        setStatusError('We could not refresh your access. Your request is still saved.');
        return;
      }
      if (receiptResult.data) setReceipt(receiptResult.data);
    } catch {
      setStatusError('We could not refresh your access. Your request is still saved.');
    } finally {
      setRefreshing(false);
    }
  }, [fetchProfile, navigate, nonprofitId]);

  useEffect(() => {
    void refreshAccess();
  }, [refreshAccess]);

  useEffect(() => {
    if (receipt?.decision === 'rejected') return () => undefined;
    const timer = window.setInterval(() => void refreshAccess(), 15_000);
    return () => window.clearInterval(timer);
  }, [receipt?.decision, refreshAccess]);

  useEffect(() => {
    if (!nonprofitId) return () => undefined;
    let cancelled = false;
    setLoading(true);
    void nonprofitIntakeApi.getJoiningOrganization(nonprofitId).then((res) => {
      if (cancelled) return;
      if (res.data) setFetched({ name: res.data.name, logoUrl: res.data.logo_url });
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const orgName = fetched?.name || seedName || null;
  const logoUrl = fetched?.logoUrl || seedLogo || null;
  const displayName = orgName || 'your organization';
  const inviteRole = workspaceAccess?.invitationRole || null;
  const signedInAs = profile?.full_name || profile?.email || 'your account';

  const showNameSkeleton = loading && !orgName;
  const showLogoSkeleton = loading && !logoUrl;
  const monogram = orgName ? orgName.trim().charAt(0).toUpperCase() : '✦';
  const rejected = receipt?.decision === 'rejected';
  const approved = receipt?.decision === 'approved';

  return (
    <div style={pageStyle}>
      <style>{keyframesCss}</style>
      <div style={columnStyle}>
        <div style={cardStyle} className="ml-pending-card">
          <p style={eyebrowStyle}>{rejected ? 'Decision recorded' : 'Almost there'}</p>

          {showLogoSkeleton ? (
            <div style={skeletonLogoStyle} className="ml-pending-shimmer" aria-hidden="true" />
          ) : (
            <div style={logoFrameStyle}>
              {/* Hotlinked from the org's own site in almost every case, so a
                  dead URL falls back to the monogram, not a broken glyph. */}
              <OrgLogo
                src={logoUrl}
                alt={`${displayName} logo`}
                style={logoImgStyle}
                fallback={monogram}
                fallbackStyle={monogramStyle}
              />
            </div>
          )}

          {showNameSkeleton ? (
            <div style={skeletonNameStyle} className="ml-pending-shimmer" aria-hidden="true" />
          ) : (
            <h1 style={orgNameStyle}>{displayName}</h1>
          )}

          <p style={headlineStyle}>
            {rejected
              ? 'Access was not approved'
              : approved
                ? 'Access approved'
                : "You're almost in"}
          </p>
          <p style={bodyStyle}>
            {rejected ? (
              <>
                An administrator at <strong>{displayName}</strong> denied this request.
                {' Contact them if you need a different access level.'}
              </>
            ) : approved ? (
              <>
                An administrator at <strong>{displayName}</strong> approved your request. We are
                finishing your workspace access now.
              </>
            ) : (
              <>
                You&apos;re verified for <strong>{displayName}</strong>. Your admin will add you to
                the workspace soon, and we&apos;ll email you the moment you&apos;re in.
              </>
            )}
          </p>

          <div style={signedInBoxStyle}>
            <div>
              Signed in as <strong>{signedInAs}</strong>
            </div>
            {inviteRole ? (
              <div style={{ marginTop: '4px' }}>Requested access role: {inviteRole}</div>
            ) : null}
            {receipt ? (
              <div style={{ marginTop: '4px' }}>
                {receipt.reviewer_display_name || 'Organization administrator'} recorded this
                decision on {new Date(receipt.decided_at).toLocaleDateString()}.
              </div>
            ) : null}
          </div>

          <div style={ctaColumnStyle}>
            {!rejected ? (
              <button
                type="button"
                onClick={() => void refreshAccess()}
                disabled={refreshing}
                className="ml-glass-cta ml-glass-cta--nav-pill no-underline"
                style={primaryCtaStyle}
              >
                {refreshing ? 'Checking access…' : 'Check access'}
              </button>
            ) : null}
            {statusError ? (
              <p role="alert" style={{ margin: 0, fontSize: 12 }}>
                {statusError}
              </p>
            ) : null}
            <Link
              to="/"
              className="ml-glass-cta ml-glass-cta--nav-pill ml-glass-cta--outline-gold no-underline"
              style={secondaryCtaStyle}
            >
              Explore Mind Light while you wait
            </Link>
          </div>
        </div>

        <WorkspaceQuote reserveBottomPx={120} maxWidthPx={480} textAlign="center" />
      </div>
    </div>
  );
};

export default WorkspaceAccessPendingPage;
