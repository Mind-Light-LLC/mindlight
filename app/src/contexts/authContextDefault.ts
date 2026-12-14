/**
 * The value `useAuth()` returns when no `AuthProvider` is mounted above it.
 *
 * Extracted from AuthContext.tsx on 2026-08-25 when adding the SSO methods pushed that
 * file over the modularity cap. It is a clean seam rather than a convenient one: this
 * object is inert data describing the no-provider fallback, it references nothing in the
 * provider, and its one rule (every method shape the provider exposes must appear here,
 * or a hook sees `undefined` and reports "signInWithOtp is not a function") is easier to
 * hold when the shape is the only thing in the file.
 */

const authOutsideProviderError = () => {
  throw new Error(
    'Authentication is not ready. Reload the page. If this keeps happening, contact support@mindlight.studio.',
  );
};

/**
 * Default context must expose the same method shapes as AuthProvider so hooks never see
 * `undefined` for `signInWithOtp` (which surfaces as "signInWithOtp is not a function").
 */
export const AUTH_CONTEXT_DEFAULT: Record<string, unknown> = {
  /** False until `AuthProvider` mounts; distinguishes missing provider from `isConfigured` (Supabase env). */
  authProviderActive: false,
  user: null,
  loading: true,
  authError: null,
  authEvent: null,
  isConfigured: false,
  isPasswordRecovery: false,
  signInWithOtp: async () => {
    authOutsideProviderError();
  },
  signInWithGoogleOAuth: async () => {
    authOutsideProviderError();
  },
  signInWithSso: async () => {
    authOutsideProviderError();
  },
  // Fails to "no SSO" outside a provider for the same reason lookupSsoDomainAuth
  // fails open on error: the probe gates which sign-in form is offered, and a
  // throw here would blank the login page rather than degrade it.
  lookupSsoDomain: async () => ({
    ssoAvailable: false,
    ssoRequired: false,
    providerKind: null,
  }),
  verifyOtp: async () => ({ data: null, error: new Error('Auth not initialized') }),
  signIn: async () => authOutsideProviderError(),
  signUp: async () => authOutsideProviderError(),
  signOut: async () => ({ error: null }),
  resetPassword: async () => authOutsideProviderError(),
  clearAuthError: () => {},
  enrollMfa: async () => authOutsideProviderError(),
  verifyMfa: async () => authOutsideProviderError(),
  listMfaFactors: async () => authOutsideProviderError(),
  unenrollMfa: async () => authOutsideProviderError(),
  getAalLevel: async () => authOutsideProviderError(),
  userType: 'donor',
  isNonprofitAdmin: false,
  isDonor: true,
  isAdmin: false,
  isPlatformAdmin: false,
  isVolunteer: false,
};
