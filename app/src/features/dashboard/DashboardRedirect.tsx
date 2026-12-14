import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { dashboardApi } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { hasPendingClaimInStorage, resolveDashboardAccess } from '@lib/dashboardAccess';
import { dashboardPathFor, markConfirmedNonprofitId } from '@lib/dashboardPathFor';
import { clearAuthHandoff, isDashboardRoute, writeAuthHandoff } from '@lib/auth/authHandoff';
import { readActiveWorkspaceId } from '@lib/auth/activeWorkspace';
import { readPendingClaim } from '@lib/claimFlow';
import { captureError, trackEvent } from '@lib/monitoring';

/** How long a profile may load before the door stops waiting on this page. */
export const PROFILE_TIMEOUT_MS = 5000;

/**
 * Where the door goes when the profile does not arrive in time.
 *
 * A signed-in person who already picked a workspace stays there. `/create-account`
 * forwards straight to `/onboarding`, so the old fallback photographed every
 * workspace frame as the onboarding chain and the compliance card never mounted.
 * Someone with no remembered workspace still starts account creation.
 */
export function dashboardProfileTimeoutPath(input: {
  signedIn: boolean;
  activeWorkspaceId: string | null;
  search: string;
  hash: string;
}): string {
  const id = input.signedIn ? (input.activeWorkspaceId ?? '').trim() : '';
  if (!id) return '/create-account';
  return `${dashboardPathFor(id)}${input.search}${input.hash}`;
}

/**
 * DashboardRedirect
 * ─────────────────
 * Keeps /dashboard aligned with the same identity-first access resolver used
 * by dashboard route protection and data fetching.
 *
 * It is also the uuid leg of the one dashboard door: /dashboard/:id with a
 * uuid-shaped id renders this instead of the workspace, the alias is resolved
 * to the text id first (uuid first, legacy text second), and the unchanged
 * membership check then decides where the person lands. A uuid nobody carries
 * stays a uuid and is refused by that check like any unknown id.
 */
const DashboardRedirect = () => {
  const { user, loading: authLoading } = useAuth();
  const { profile, profileLoading } = useProfile();
  const { id: urlId } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectedRef = useRef(false);
  const resolvingRef = useRef(false);
  const timeoutRef = useRef(null);
  const pendingClaim = readPendingClaim();
  const correlationId = pendingClaim?.correlationId || null;

  // Latched rather than depended on: this is a one-shot 5s watchdog, so taking these
  // as effect dependencies would re-arm the timer every time the route or claim
  // changed. Reading them through a ref reports the state at fire time, which is what
  // the telemetry is actually asking about, without restarting the countdown.
  const timeoutContextRef = useRef({
    correlationId,
    nonprofitId: pendingClaim?.nonprofitId || null,
    route: location.pathname,
    search: location.search,
    hash: location.hash,
    signedIn: Boolean(user),
    authLoading,
    activeWorkspaceId: readActiveWorkspaceId(),
  });
  timeoutContextRef.current = {
    correlationId,
    nonprofitId: pendingClaim?.nonprofitId || null,
    route: location.pathname,
    search: location.search,
    hash: location.hash,
    signedIn: Boolean(user),
    authLoading,
    activeWorkspaceId: readActiveWorkspaceId(),
  };

  // Safety timeout: if the profile never loads, stay on a remembered workspace.
  // Account creation is only for someone who has not picked one yet.
  useEffect(() => {
    if (redirectedRef.current) return undefined;
    let extended = false;

    const arm = () => {
      timeoutRef.current = setTimeout(fire, PROFILE_TIMEOUT_MS);
    };
    const fire = () => {
      if (redirectedRef.current) return;
      const ctx = timeoutContextRef.current;
      if (ctx.authLoading && !extended) {
        extended = true;
        arm();
        return;
      }
      const destination = dashboardProfileTimeoutPath(ctx);
      console.warn(`[DashboardRedirect] Timeout waiting for profile → ${destination}`);
      trackEvent('dashboard_redirect_blocked', {
        correlationId: ctx.correlationId,
        nonprofit_id: ctx.nonprofitId,
        reason: 'profile_timeout',
        route: ctx.route,
      });
      captureError(new Error('Dashboard redirect timed out while waiting for profile.'), {
        scope: 'dashboard_redirect_timeout',
        correlationId: ctx.correlationId,
        nonprofitId: ctx.nonprofitId,
        route: ctx.route,
      });
      if (destination !== '/create-account') {
        const id = (ctx.activeWorkspaceId ?? '').trim();
        if (id) markConfirmedNonprofitId(id);
      } else {
        clearAuthHandoff();
      }
      redirectedRef.current = true;
      navigate(destination, { replace: true });
    };
    arm();

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [navigate]);

  useEffect(() => {
    if (redirectedRef.current) return;

    // Wait for auth
    if (authLoading) return;
    if (!user) {
      redirectedRef.current = true;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      clearAuthHandoff();
      navigate('/login', { replace: true, state: { from: location } });
      return;
    }

    // Wait for profile to finish loading
    if (profileLoading) return;
    // One resolution at a time: the uuid lookup is async, and a re-render while
    // it is in flight must not start a second one.
    if (resolvingRef.current) return;
    resolvingRef.current = true;

    const decide = async () => {
      // uuid first, legacy text second; a bare /dashboard has no id and is unchanged.
      const requestedNonprofitId = await dashboardApi.resolveDoorNonprofitId(urlId);
      if (redirectedRef.current) return;

      const access = resolveDashboardAccess({
        user,
        profile,
        requestedNonprofitId,
        hasPendingClaim: hasPendingClaimInStorage(),
        lastActiveNonprofitId: readActiveWorkspaceId(),
      });

      redirectedRef.current = true;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);

      if (isDashboardRoute(access.redirectTo)) {
        writeAuthHandoff(access.redirectTo);
      } else {
        clearAuthHandoff();
        trackEvent('dashboard_redirect_blocked', {
          correlationId,
          nonprofit_id: access.canonicalNonprofitId || pendingClaim?.nonprofitId || null,
          reason: access.reason,
          identityType: access.identityType || null,
          route: location.pathname,
        });
      }

      const fallbackPath =
        access.outcome === 'allow' && access.canonicalNonprofitId
          ? dashboardPathFor(access.canonicalNonprofitId)
          : '/create-account';
      const destination = access.redirectTo || fallbackPath;
      if (isDashboardRoute(destination)) {
        const confirmedId =
          access.canonicalNonprofitId ||
          destination.replace(/^\/dashboard\/?/, '').split(/[?#]/)[0];
        if (confirmedId) {
          markConfirmedNonprofitId(confirmedId);
        }
      }
      navigate(
        isDashboardRoute(destination)
          ? `${destination}${location.search}${location.hash}`
          : destination,
        { replace: true },
      );
    };

    void decide().finally(() => {
      resolvingRef.current = false;
    });
  }, [
    authLoading,
    correlationId,
    location,
    navigate,
    pendingClaim?.nonprofitId,
    profile,
    profileLoading,
    urlId,
    user,
  ]);

  return (
    <div
      data-testid="dashboard-redirect-loading"
      aria-busy="true"
      style={{
        minHeight: '100dvh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background: 'var(--ml-color-bg-app, #faf8f4)',
        color: '#1c1917',
        fontFamily: '"Manrope", sans-serif',
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          style={{ animation: 'spin 0.85s linear infinite', flexShrink: 0 }}
        >
          <circle cx="12" cy="12" r="9" stroke="rgba(212, 175, 55, 0.28)" strokeWidth="2.5" />
          <path d="M12 3a9 9 0 0 1 9 9" stroke="#D4AF37" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <span
          style={{
            fontSize: '0.9375rem',
            fontWeight: 500,
            lineHeight: 1.5,
            color: '#514c47',
          }}
        >
          Opening your workspace...
        </span>
      </div>
    </div>
  );
};

export default DashboardRedirect;
