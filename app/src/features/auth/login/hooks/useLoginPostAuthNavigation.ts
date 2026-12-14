import { useContext, useEffect, useRef } from 'react';
import { UNSAFE_LocationContext } from 'react-router';
import { clearAllCachedNonprofitIds } from '@lib/nonprofitCache';
import { clearDemoWorkspace } from '@lib/demoWorkspace';
import { resolvePublicLoginNavigationTarget } from '@lib/auth/postAuthLanding';
import { onboardingRecoveryApi } from '@api';
import type { LoginFlowMode } from './loginFlowMode';

type SetStage = (s: string) => void;

/**
 * After successful sign-in (OTP or legacy password): runs the MFA gate, then
 * routes staff → /home or public → intended destination / pending claim / dashboard.
 *
 * Canonical hook — do not duplicate inside login pages (see
 * docs/engineering/AUTH_WORKFLOW.md invariants #2 and #4).
 *
 * `skipMfaGate` (optional, default false): when true, bypasses the
 * mfa_verification stage even if Supabase reports AAL1→AAL2 is required.
 * Used ONLY by the dev-only password login flow (see
 * src/lib/auth/devPasswordLogin.ts). Production callers must not set this.
 *
 * `freshSignIn` (optional, default false): the caller sets it true once a
 * sign-in completed on this page. `?prompt=email` ignores the user that was
 * already signed in at mount, and AuthContext hands back the same user object
 * when the same account signs in again, so identity alone can never tell a
 * re-login from the ignored session. Without this flag a signed-in visitor who
 * re-enters their email code sits at "Establishing connection" forever.
 */
export function useLoginPostAuthNavigation(options: {
  mode: LoginFlowMode;
  user: { id: string } | null;
  profileLoading: boolean;
  intendedDestination: string | null | undefined;
  fetchProfile: (
    uid?: string | null,
    opts?: { silent?: boolean },
  ) => Promise<Record<string, unknown> | null | undefined>;
  getAalLevel: () => Promise<{ nextLevel?: string; currentLevel?: string }>;
  navigateAfterAuth: (destination?: string | null) => void;
  setLoginStage: SetStage;
  skipMfaGate?: boolean;
  freshSignIn?: boolean;
}) {
  const {
    mode,
    user,
    profileLoading,
    intendedDestination,
    fetchProfile,
    getAalLevel,
    navigateAfterAuth,
    setLoginStage,
    skipMfaGate = false,
    freshSignIn = false,
  } = options;

  const isStaff = mode === 'staff';
  const defaultLanding = isStaff ? '/home' : '/dashboard';
  const hasProcessedRef = useRef(false);
  const locationCtx = useContext(UNSAFE_LocationContext);
  const search =
    locationCtx?.location?.search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const promptForEmail = new URLSearchParams(search).get('prompt') === 'email';

  useEffect(() => {
    if (!user) {
      hasProcessedRef.current = false;
    }
  }, [user]);

  useEffect(() => {
    if (!user || hasProcessedRef.current) return;
    if (promptForEmail && !freshSignIn) return;
    if (profileLoading) return;

    const processDetails = async () => {
      hasProcessedRef.current = true;

      let profileAfterFetch: Record<string, unknown> | null | undefined;
      try {
        profileAfterFetch = await fetchProfile(user.id, { silent: true });
      } catch {
        /* profile may appear shortly after first login */
      }

      try {
        const aal = await getAalLevel();
        if (aal?.nextLevel === 'aal2' && aal?.currentLevel === 'aal1') {
          if (skipMfaGate) {
            // Dev-only path: test users bypass the MFA verification stage
            // (see src/lib/auth/devPasswordLogin.ts). Production builds never
            // hit this branch because the flag forces skipMfaGate to false.
            console.warn('[Auth] MFA verification skipped for test user (dev mode).');
          } else {
            setLoginStage('mfa_verification');
            hasProcessedRef.current = false;
            return;
          }
        }
      } catch (e) {
        console.error('MFA check failed:', e);
      }

      if (isStaff) {
        navigateAfterAuth(intendedDestination || defaultLanding);
        return;
      }

      clearAllCachedNonprofitIds();
      clearDemoWorkspace();

      let destination = resolvePublicLoginNavigationTarget({
        intendedDestination: intendedDestination ?? null,
        user,
        profileAfterFetch: profileAfterFetch ?? null,
      });

      if (['/dashboard', '/map', '/funder', '/no-workspace'].includes(destination)) {
        const recovery = await onboardingRecoveryApi.loadActiveRun();
        if (recovery.data) destination = '/onboarding';
      }

      navigateAfterAuth(destination);
    };

    void processDetails();
  }, [
    user,
    profileLoading,
    intendedDestination,
    fetchProfile,
    getAalLevel,
    navigateAfterAuth,
    isStaff,
    defaultLanding,
    setLoginStage,
    skipMfaGate,
    promptForEmail,
    freshSignIn,
  ]);
}

export function usePendingClaimStorageCleanup() {
  useEffect(() => {
    const storedClaim = localStorage.getItem('pending_claim');
    if (!storedClaim) return;
    try {
      const claim = JSON.parse(storedClaim);
      const age = Date.now() - new Date(claim.timestamp).getTime();
      if (claim.status !== 'submitted' && age > 3600000) {
        localStorage.removeItem('pending_claim');
      } else if (claim.status === 'submitted' && age > 90 * 24 * 60 * 60 * 1000) {
        localStorage.removeItem('pending_claim');
      }
    } catch {
      localStorage.removeItem('pending_claim');
    }
  }, []);
}
