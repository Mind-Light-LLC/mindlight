/**
 * Dev-only password login support.
 *
 * The production login flow is passwordless (email OTP + MFA). This module
 * gates an opt-in password sign-in path used ONLY in non-production builds
 * for testing as different seeded nonprofits / personas without waiting on
 * email codes.
 *
 * Activation: set `VITE_DEV_PASSWORD_LOGIN=1` in `.env.local`. The flag is
 * ignored in production builds (`import.meta.env.PROD === true`).
 *
 * Two affordances are bundled here:
 *   1. Re-exposing the password input on the LoginPage entrance section.
 *   2. Skipping the MFA verification stage for test-user emails so dev
 *      iteration stays fast.
 *
 * Security posture:
 *   - The env flag is build-time, not runtime: it cannot be flipped by a
 *     user at runtime.
 *   - Production builds compile with `import.meta.env.PROD === true`, which
 *     forces `isDevPasswordLoginEnabled()` to false regardless of the flag.
 *   - Server-side Supabase auth still applies. This module only changes the
 *     CLIENT-side UI and post-auth navigation; it cannot bypass server-side
 *     rate limits, capability checks, or session validation.
 *
 * Future: when password login is no longer needed, delete this file and
 * remove its imports from LoginPage / useLoginPostAuthNavigation.
 */

/**
 * True when password login should be shown on the LoginPage entrance.
 * Always false in production builds.
 */
export const isDevPasswordLoginEnabled = (): boolean => {
  if (import.meta.env.PROD) return false;
  return import.meta.env.VITE_DEV_PASSWORD_LOGIN === '1';
};

/**
 * Email patterns considered test users for the purposes of the dev-mode
 * MFA skip. Mirrors (loosely) the server-side `user_has_capability`
 * test-email bypass so dev experience matches what tests see.
 */
const TEST_EMAIL_PATTERNS: ReadonlyArray<RegExp> = [/test/i, /example/i, /@mindlight\.studio$/i];

/**
 * True when the given email matches one of the test-user patterns.
 */
export const isTestUserEmail = (email: string): boolean => {
  const e = email.trim().toLowerCase();
  if (!e) return false;
  return TEST_EMAIL_PATTERNS.some((p) => p.test(e));
};

/**
 * True when the post-auth MFA verification stage should be skipped for
 * the given email. Only fires when:
 *   - dev password login is enabled (non-prod + flag set), AND
 *   - the email matches a test-user pattern.
 *
 * Server-side Supabase MFA enforcement is unaffected; this only controls
 * whether the LoginPage UI surfaces the MFA prompt.
 */
export const shouldSkipMfaForDev = (email: string | null | undefined): boolean => {
  if (!isDevPasswordLoginEnabled()) return false;
  if (!email) return false;
  return isTestUserEmail(email);
};
