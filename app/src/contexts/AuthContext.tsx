/**
 * @module AuthContext
 *
 * Central authentication provider for the Mind Light platform.
 * Wraps Supabase Auth and adds: error translation, retry logic,
 * proactive session refresh, MFA enrollment.
 *
 * Identity is email + password (or email OTP / magic link). Third-party
 * Community map sign-in may use Google OAuth via `signInWithGoogleOAuth`.
 * Nonprofit `/login` is email OTP, plus enterprise SAML for domains that have
 * a registered identity provider (`lookupSsoDomain` then `signInWithSso`).
 * (Google Workspace
 * integrations for signed-in teams are a separate feature, handled by
 * `@api/domains/googleWorkspace`, not identity.)
 *
 * ## Exported Hooks
 *
 * ### useAuth() — Primary hook (merges auth + profile)
 * @returns {Object}
 * @property {Object|null}  user               - Supabase user object
 * @property {boolean}      loading            - True during initial auth check
 * @property {string|null}  authError          - Last translated error message
 * @property {string|null}  authEvent          - Last Supabase auth event name
 * @property {Object|null}  profile            - From UserProfileContext
 * @property {string}       userType           - 'donor' | 'nonprofit_admin' | 'volunteer' | 'platform_admin'
 * @property {boolean}      isNonprofitAdmin   - Shorthand
 * @property {boolean}      isDonor            - Shorthand
 * @property {boolean}      isPlatformAdmin    - Shorthand
 * @property {boolean}      isVolunteer        - Shorthand
 * @property {Function}     signIn             - (email, password) => Promise
 * @property {Function}     signUp             - (email, password, metadata?) => Promise
 * @property {Function}     signOut            - () => Promise
 * @property {Function}     signInWithOtp      - email string or { email, options?: { shouldCreateUser, emailRedirectTo } } or { phone }
 * @property {Function}     verifyOtp          - (email, token) => Promise
 * @property {Function}     resetPassword      - (email) => Promise
 * @property {Function}     enrollMfa          - () => Promise<{totp, id}>
 * @property {Function}     verifyMfa          - (factorId, code) => Promise
 * @property {Function}     listMfaFactors     - () => Promise
 * @property {Function}     unenrollMfa        - (factorId) => Promise
 * @property {Function}     getAalLevel        - () => Promise
 *
 * ### useAuthSession() — Auth-only (no profile merge)
 * Use when you only need session/user state without profile re-renders.
 *
 * ### useUserRole() — Role-only
 * Returns just the resolved userType and boolean flags.
 */
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import { useProfile } from './UserProfileContext';
import { clearAllCachedNonprofitIds } from '@lib/nonprofitCache';
import { clearDemoWorkspace } from '@lib/demoWorkspace';
import { api } from '@api/client';
import {
  identifyUser,
  trackEvent,
  resetUserIdentity,
  setMonitoringOrganization,
} from '@lib/monitoring';
import { translateError } from '@lib/auth/authHelpers';
import {
  isAuthConfigured,
  getSessionAuth,
  refreshSessionAuth,
  onAuthStateChangeAuth,
  refreshIdentityRpc,
  signOutAuth,
  signUpAuth,
  signInAuth,
  resetPasswordAuth,
  signInWithOtpAuth,
  signInWithGoogleOAuthAuth,
  signInWithSsoAuth,
  lookupSsoDomainAuth,
  verifyOtpAuth,
} from '@api/domains/auth';
import {
  enrollMfaApi,
  verifyMfaApi,
  listMfaFactorsApi,
  unenrollMfaApi,
  getAalLevelApi,
} from '@lib/auth/mfaApi';
import { clearMindlightSessionStorage, clearMindlightLocalStorage } from '@lib/auth/authStorage';
import { AUTH_CONTEXT_DEFAULT } from './authContextDefault';

const AuthContext = createContext<any>(AUTH_CONTEXT_DEFAULT);

// ═══════════════════════════════════════════════════════════════════════════════
// ROLE CONSTANTS — single source of truth for user types
// These map 1:1 to the profiles.user_type DB enum.
// ═══════════════════════════════════════════════════════════════════════════════
export const USER_TYPES = {
  DONOR: 'donor', // Donors, map users, community members
  NONPROFIT_ADMIN: 'nonprofit_admin', // Nonprofit CRM dashboard users
  PLATFORM_ADMIN: 'platform_admin', // Platform super-admins
  VOLUNTEER: 'volunteer', // Volunteers
} as const;

// Map any legacy role string from DB/JWT metadata to the canonical user_type
const normalizeRole = (role: string | null | undefined): string => {
  if (!role) return USER_TYPES.DONOR;
  const lower = role.toLowerCase();
  if (['client', 'community'].includes(lower)) return USER_TYPES.DONOR;
  if (['nonprofit', 'owner', 'founder', 'executive_director'].includes(lower))
    return USER_TYPES.NONPROFIT_ADMIN;
  if (lower === 'admin') return USER_TYPES.PLATFORM_ADMIN;
  return role;
};

// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARDS-COMPATIBLE useAuth() HOOK
// Merges auth session data with profile data so existing components
// don't need to change. New components should prefer:
//   useAuthSession() — for auth-only data (user, signIn, signOut, etc.)
//   useProfile()     — for profile data (profile, fetchProfile)
// ═══════════════════════════════════════════════════════════════════════════════
export const useAuthSession = () => useContext(AuthContext);

export const useAuth = () => {
  const auth = useContext(AuthContext);
  const profileCtx = useProfile();

  // profile.user_type is the single source of truth, resolved by the DB trigger.
  // Fall back to JWT/metadata role for the brief window before profile loads.
  const userType =
    profileCtx.profile?.user_type || normalizeRole(profileCtx.profile?.role || auth.userType);

  return {
    ...auth,
    profile: profileCtx.profile,
    fetchProfile: profileCtx.fetchProfile,
    userType,
    isNonprofitAdmin: userType === USER_TYPES.NONPROFIT_ADMIN,
    isDonor: userType === USER_TYPES.DONOR,
    isAdmin: userType === USER_TYPES.PLATFORM_ADMIN,
    isPlatformAdmin: userType === USER_TYPES.PLATFORM_ADMIN,
    isVolunteer: userType === USER_TYPES.VOLUNTEER,
  };
};

export const useUserRole = () => {
  const { userType: rawAuthUserType } = useContext(AuthContext);
  const { profile } = useProfile();

  const userType = profile?.user_type || normalizeRole(profile?.role || rawAuthUserType);

  return {
    userType,
    isNonprofitAdmin: userType === USER_TYPES.NONPROFIT_ADMIN,
    isDonor: userType === USER_TYPES.DONOR,
    isAdmin: userType === USER_TYPES.PLATFORM_ADMIN,
    isPlatformAdmin: userType === USER_TYPES.PLATFORM_ADMIN,
    isVolunteer: userType === USER_TYPES.VOLUNTEER,
  };
};

// Error translation and retry logic extracted to @lib/auth/authHelpers

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [authEvent, setAuthEvent] = useState(null);

  const mountedRef = useRef(true);
  const sessionRefreshIntervalRef = useRef(null);
  // The init effect below runs once, so a `loading` read inside its 5s watchdog would
  // be pinned to the mount-time value of `true` and the timeout would report a failure
  // on every session, including ones that resolved immediately. Mirror it in a ref so
  // the watchdog sees the current value.
  const loadingRef = useRef(true);
  loadingRef.current = loading;

  // ── Sign-in vs revalidation ────────────────────────────────────────────────
  // A Supabase `SIGNED_IN` event is not proof of a fresh login. supabase-js
  // re-emits it on token refresh and whenever a tab regains focus and
  // revalidates, so without a guard every open tab replays the whole login
  // cascade (identity RPC, profile fetch, audit write, identify, analytics)
  // several times a minute. Production PostHog showed ~19 `login_completed`
  // events for a single login on 2026-07-30, in bursts across every tab; each
  // cascade re-fetched the profile, which re-rendered and re-fetched the whole
  // dashboard tree. Remembering who we last saw tells a real sign-in (user id
  // changed) from a revalidation of the session we already have.
  const lastAuthUserIdRef = useRef(null);
  const lastAccessTokenRef = useRef(null);

  // Get profile context to trigger fetches on auth events
  const { fetchProfile, clearProfile } = useProfile();

  // ═══════════════════════════════════════════════════════════════════════════
  // SESSION REFRESH: Proactive token refresh before expiry
  // ═══════════════════════════════════════════════════════════════════════════
  const setupSessionRefresh = useCallback((session) => {
    if (sessionRefreshIntervalRef.current) {
      clearInterval(sessionRefreshIntervalRef.current);
    }

    if (!session?.expires_at) return;

    const expiresAt = session.expires_at * 1000;
    const now = Date.now();
    const timeUntilExpiry = expiresAt - now;
    const refreshDelay = Math.max(timeUntilExpiry - 5 * 60 * 1000, 10 * 60 * 1000);

    sessionRefreshIntervalRef.current = setTimeout(async () => {
      if (!mountedRef.current || !isAuthConfigured()) return;

      try {
        const { data, error } = await refreshSessionAuth();
        if (error) throw error;
        if (data.session) {
          setupSessionRefresh(data.session);
        }
      } catch (err) {
        console.error('Session refresh failed:', err);
      }
    }, refreshDelay);
  }, []);

  // ═══════════════════════════════════════════════════════════════════════════
  // AUTH STATE INITIALIZATION & EVENT HANDLING
  // ═══════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!isAuthConfigured()) {
      setLoading(false);
      return undefined;
    }

    mountedRef.current = true;

    const timeout = setTimeout(() => {
      if (mountedRef.current && loadingRef.current) {
        console.warn('Auth initialization timeout - proceeding without session');
        setLoading(false);
      }
    }, 5000);

    const initializeAuth = async () => {
      try {
        const {
          data: { session },
          error,
        } = await getSessionAuth();

        if (error) {
          console.error('Session fetch error:', error);
          setAuthError(translateError(error));
        }

        if (mountedRef.current) {
          const currentUser = session?.user ?? null;
          setUser(currentUser);

          if (currentUser) {
            // Seed the guard: a page load with an existing session is already
            // handled here, so a `SIGNED_IN` emitted straight afterwards is a
            // revalidation, not a login. `alreadyHandled` covers the reverse
            // order too, since this is async and the listener is live.
            const alreadyHandled = lastAuthUserIdRef.current === currentUser.id;
            lastAuthUserIdRef.current = currentUser.id;
            lastAccessTokenRef.current = session?.access_token ?? null;
            if (!alreadyHandled) fetchProfile(currentUser.id);
            setupSessionRefresh(session);
          }

          setLoading(false);
          clearTimeout(timeout);
        }
      } catch (err) {
        console.error('Auth initialization error:', err);
        if (mountedRef.current) {
          setLoading(false);
          clearTimeout(timeout);
        }
      }
    };

    initializeAuth();

    // ═══════════════════════════════════════════════════════════════════════
    // EVENT-SPECIFIC AUTH STATE CHANGE HANDLING
    // ═══════════════════════════════════════════════════════════════════════
    const {
      data: { subscription },
    } = onAuthStateChangeAuth((event, session) => {
      if (!mountedRef.current) return;

      setAuthEvent(event);
      setAuthError(null);

      switch (event) {
        case 'SIGNED_IN': {
          const signedInUser = session?.user ?? null;

          if (!signedInUser) {
            setUser(null);
            break;
          }

          // Same user as last time means supabase-js is revalidating a session
          // we already have, not reporting a login. See `lastAuthUserIdRef`.
          const isRevalidation = lastAuthUserIdRef.current === signedInUser.id;
          const nextAccessToken = session.access_token ?? null;
          const tokenChanged = lastAccessTokenRef.current !== nextAccessToken;
          lastAuthUserIdRef.current = signedInUser.id;
          lastAccessTokenRef.current = nextAccessToken;

          // Hold the existing object when the user is unchanged so a
          // revalidation does not re-render every consumer of `user`.
          setUser((prev) => (prev?.id === signedInUser.id ? prev : signedInUser));

          if (isRevalidation) {
            // Keep the proactive refresh timer aligned with the new expiry and
            // stop there: no identity RPC, no profile re-fetch, no audit row,
            // no identify, no `login_completed`.
            if (tokenChanged) setupSessionRefresh(session);
            break;
          }

          // Re-resolve user_type on every login (handles role changes since last session)
          void (async () => {
            try {
              await refreshIdentityRpc();
            } catch {
              /* fallback to profile fetch below */
            } finally {
              fetchProfile(signedInUser.id);
            }
          })();
          setupSessionRefresh(session);
          api.auditLog({ action: 'login_success', status: 'completed' });
          identifyUser(signedInUser.id, { email: signedInUser.email });
          trackEvent('login_completed', {
            method: signedInUser.app_metadata?.provider || 'email',
          });
          break;
        }

        case 'SIGNED_OUT':
          api.auditLog({ action: 'logout', status: 'completed' });
          setUser(null);
          // Forget who we saw so the next `SIGNED_IN` counts as a real login,
          // including a sign-in as a different user.
          lastAuthUserIdRef.current = null;
          lastAccessTokenRef.current = null;
          clearProfile();
          // ── Full session cleanup: wipe ALL cached state ──
          clearAllCachedNonprofitIds();
          clearDemoWorkspace();
          clearMindlightSessionStorage();
          clearMindlightLocalStorage();
          if (sessionRefreshIntervalRef.current) {
            clearTimeout(sessionRefreshIntervalRef.current);
          }
          resetUserIdentity();
          setMonitoringOrganization(null);
          break;

        // Handled on its own terms, never through the login path: a refreshed
        // token is a new credential for a session we already have.
        case 'TOKEN_REFRESHED':
          if (session) {
            lastAuthUserIdRef.current = session.user?.id ?? lastAuthUserIdRef.current;
            lastAccessTokenRef.current = session.access_token ?? null;
            // Only update user state if the user actually changed
            // to avoid cascading re-renders on tab focus
            setUser((prev) => {
              if (prev?.id === session.user?.id) return prev;
              return session.user;
            });
            setupSessionRefresh(session);
          }
          break;

        case 'USER_UPDATED':
          setUser(session?.user ?? null);
          if (session?.user) {
            fetchProfile(session.user.id, { silent: true });
          }
          break;

        case 'PASSWORD_RECOVERY':
          api.auditLog({ action: 'password_recovery_mode_entered', status: 'completed' });
          break;

        case 'INITIAL_SESSION':
          break;

        default:
          break;
      }

      setLoading(false);
    });

    return () => {
      mountedRef.current = false;
      clearTimeout(timeout);
      if (sessionRefreshIntervalRef.current) {
        clearTimeout(sessionRefreshIntervalRef.current);
      }
      if (subscription) subscription.unsubscribe();
    };
  }, [fetchProfile, clearProfile, setupSessionRefresh]);

  // ═══════════════════════════════════════════════════════════════════════════
  // AUTH METHODS with enhanced error handling
  // ═══════════════════════════════════════════════════════════════════════════
  const signUp = (email, password, metadata: Record<string, any> = {}) =>
    signUpAuth(email, password, metadata, { setAuthError });

  const signIn = (email, password) => signInAuth(email, password, { setAuthError });

  const signOut = useCallback(
    async (options: { redirectTo?: string | null } = {}) => {
      if (!isAuthConfigured()) return { error: null };
      const { redirectTo = null } = options;
      setAuthError(null);

      // ── Redirect handoff: when a target is given, navigate there right away ──
      // Clearing `user` in-place makes the SPA re-render into its logged-out
      // home for the duration of the async sign-out, which flashes the wrong
      // screen before the redirect lands. Instead we hand off immediately with a
      // full navigation (the browser keeps the current page painted until the
      // new document is ready) and let LogoutScreen actually clear the session
      // behind its own pending state. No flash of the logged-out home.
      if (redirectTo && typeof window !== 'undefined') {
        window.location.replace(redirectTo);
        return { error: null };
      }

      // ── Eagerly clear ALL state BEFORE calling signOutAuth() ──
      setUser(null);
      clearProfile();
      clearAllCachedNonprofitIds();
      clearDemoWorkspace();
      clearMindlightSessionStorage();
      try {
        localStorage.removeItem('pending_claim');
        localStorage.removeItem('mindlight_active_dashboard_tab');
      } catch {
        /* noop */
      }

      try {
        const result = await signOutAuth();
        if (result.error) {
          console.error('Sign out error:', result.error);
        }
        return result;
      } catch (err) {
        console.error('Sign out exception:', err);
        return { error: err };
      }
    },
    [clearProfile],
  ); // clearProfile is stable from useProfile

  const resetPassword = (email) => resetPasswordAuth(email, { setAuthError });

  const signInWithOtp = (input: Parameters<typeof signInWithOtpAuth>[0]) =>
    signInWithOtpAuth(input, { setAuthError });

  const signInWithGoogleOAuth = (options?: { redirectPath?: string }) =>
    signInWithGoogleOAuthAuth(options, { setAuthError });

  const signInWithSso = (email: string, options?: { redirectPath?: string }) =>
    signInWithSsoAuth(email, options, { setAuthError });

  // No setAuthError dependency: this runs on every email the user types at the
  // login form, and a probe miss is not an error the user should be shown.
  const lookupSsoDomain = (email: string) => lookupSsoDomainAuth(email);

  const verifyOtp = (
    identifier: string,
    token: string,
    type: 'magiclink' | 'email' | 'recovery' | 'sms' = 'magiclink',
  ) => verifyOtpAuth(identifier, token, type, { setAuthError });

  // ═══════════════════════════════════════════════════════════════════════════
  // MULTI-FACTOR AUTHENTICATION (MFA / 2FA)
  // ═══════════════════════════════════════════════════════════════════════════
  const enrollMfa = useCallback(() => enrollMfaApi({ setAuthError }), []);

  const verifyMfa = useCallback(
    (factorId, code) => verifyMfaApi(factorId, code, { setAuthError }),
    [],
  );

  const listMfaFactors = useCallback(() => listMfaFactorsApi(), []);

  const unenrollMfa = useCallback((factorId) => unenrollMfaApi(factorId, { setAuthError }), []);

  const getAalLevel = useCallback(() => getAalLevelApi(), []);

  // ═══════════════════════════════════════════════════════════════════════════
  // UTILITY: Clear auth errors manually
  // ═══════════════════════════════════════════════════════════════════════════
  const clearAuthError = useCallback(() => setAuthError(null), []);

  // Expose raw role, computed role logic moved to useUserRole to access profile.
  //
  // SECURITY: user_metadata is writable by the user it describes, through
  // supabase.auth.updateUser and through options.data at signup, and 9 of 22
  // live accounts already carry a role key in it. So it can never mint
  // authority here. Anything that would normalize to a privileged role is
  // clamped to the unprivileged default; the real role comes from
  // profiles.user_type, which the DB trigger resolves and which
  // ProtectedRoute:70 already prefers. This value is only the fallback for the
  // window before the profile resolves, and that window is exactly where the
  // escalation lived.
  const userType = useMemo(() => {
    const normalized = normalizeRole(user?.user_metadata?.role);
    const isPrivileged =
      normalized === USER_TYPES.PLATFORM_ADMIN || normalized === USER_TYPES.NONPROFIT_ADMIN;
    return isPrivileged ? USER_TYPES.DONOR : normalized;
  }, [user]);

  const isNonprofitAdmin = userType === USER_TYPES.NONPROFIT_ADMIN;
  const isDonor = userType === USER_TYPES.DONOR;
  const isAdmin = userType === USER_TYPES.PLATFORM_ADMIN;
  const isPlatformAdmin = userType === USER_TYPES.PLATFORM_ADMIN;
  const isVolunteer = userType === USER_TYPES.VOLUNTEER;

  const value = {
    authProviderActive: true,
    // Auth methods
    signUp,
    signIn,
    signInWithOtp,
    signInWithGoogleOAuth,
    signInWithSso,
    lookupSsoDomain,
    verifyOtp,
    signOut,
    resetPassword,
    clearAuthError,

    // MFA methods
    enrollMfa,
    verifyMfa,
    listMfaFactors,
    unenrollMfa,
    getAalLevel,

    // Session state (no profile — that lives in UserProfileContext now)
    user,
    loading,
    authError,
    authEvent,
    isConfigured: isAuthConfigured(),
    isPasswordRecovery: authEvent === 'PASSWORD_RECOVERY',
    // Role helpers
    userType,
    isNonprofitAdmin,
    isDonor,
    isAdmin,
    isPlatformAdmin,
    isVolunteer,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
