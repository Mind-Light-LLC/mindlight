import type { SsoDomainProbe } from './hooks/useSsoEntry';

/**
 * Narrow, typed contract for the pieces of `useAuth()` that LoginPage actually reads.
 * Prevents `useAuth() as any` drift and any accidental coupling to password-era APIs.
 *
 * Single-source-of-truth invariants (see docs/engineering/AUTH_WORKFLOW.md):
 *  - Post-auth navigation goes through `useLoginPostAuthNavigation`, which is
 *    aligned with `resolvePostAuthLandingPath`.
 *  - No ad-hoc `navigate('/dashboard')` calls from this file outside of the
 *    `navigateAfterAuth` helper (which itself only writes the auth handoff).
 */
export interface LoginAuthContract {
  /** Present on builds with hardened auth context; `false` means hooks ran outside `AuthProvider`. */
  authProviderActive?: boolean;
  user: { id: string; email?: string | null } | null;
  signInWithOtp: (args: {
    email: string;
    options?: { shouldCreateUser?: boolean; emailRedirectTo?: string };
  }) => Promise<{
    error?: { message?: string } | null;
    friendlyError?: string;
  } | null>;
  verifyOtp: (
    email: string,
    code: string,
    type: 'email' | 'recovery' | 'sms',
  ) => Promise<{
    error?: { message?: string } | null;
    friendlyError?: string;
  } | null>;
  /**
   * Dev-only password sign-in. Only invoked when
   * `isDevPasswordLoginEnabled()` is true and the user supplied a
   * password in the entrance form. Production builds force the env flag
   * off, so this path is unreachable in prod. See
   * src/lib/auth/devPasswordLogin.ts for the security posture.
   */
  signIn?: (
    email: string,
    password: string,
  ) => Promise<{
    error?: { message?: string } | null;
    friendlyError?: string;
  } | null>;
  authError: string | null;
  getAalLevel: () => Promise<{ nextLevel?: string; currentLevel?: string }>;
  listMfaFactors: () => Promise<unknown>;
  verifyMfa: (factorId: string, code: string) => Promise<unknown>;
  signOut: () => Promise<unknown>;
  clearAuthError: () => void;
  lookupSsoDomain: (email: string) => Promise<SsoDomainProbe>;
  signInWithSso: (
    email: string,
    options?: { redirectPath?: string },
  ) => Promise<{ error?: { message?: string } | null; friendlyError?: string } | null>;
  signInWithGoogleOAuth?: (options?: {
    redirectPath?: string;
  }) => Promise<{ error?: { message?: string } | null; friendlyError?: string } | null>;
}
