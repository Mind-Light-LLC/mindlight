/**
 * Auth domain — thin wrappers + action handlers around Supabase Auth.
 *
 * Lives under src/api so it is the single sanctioned place to import
 * `@lib/supabaseClient` for identity (Rule 4). AuthContext composes these:
 * session wrappers feed the provider's lifecycle, and the action functions
 * carry the full sign-up/in/out + OTP/OAuth/reset logic (error translation,
 * retry, audit logging), taking `{ setAuthError }` like the MFA api.
 */
import { supabase } from '@lib/supabaseClient';
import { emailApi } from '@api/domains/email';
import { api } from '@api/client';
import { trackEvent } from '@lib/monitoring';
import { isObfuscatedExistingUserSignUp, translateError, withRetry } from '@lib/auth/authHelpers';

export interface AuthActionDeps {
  setAuthError: (err: string | null) => void;
}

/** True once Supabase env is configured (the client exists). */
export const isAuthConfigured = () => !!supabase;

// ── Thin session wrappers (orchestration stays in AuthProvider) ──────────────
export const getSessionAuth = () => supabase.auth.getSession();
/** Server-verified current user. Prefer getSessionUserAuth unless the caller
 *  explicitly needs live server re-verification. */
export const getUserAuth = () => supabase.auth.getUser();
/** Memory-cached session user without acquiring a cross-tab getUser network lock.
 *  Falls back to getUserAuth only when a test stub omits getSession. */
export const getSessionUserAuth = async () => {
  if (typeof supabase?.auth?.getSession === 'function') {
    const { data, error } = await supabase.auth.getSession();
    return { data: { user: data?.session?.user ?? null }, error: error ?? null };
  }
  if (typeof supabase?.auth?.getUser === 'function') {
    return getUserAuth();
  }
  return { data: { user: null }, error: null };
};
/** Update the signed-in user's password, email, or user_metadata. */
export const updateUserAuth = (attributes: Parameters<typeof supabase.auth.updateUser>[0]) =>
  supabase.auth.updateUser(attributes);
export const refreshSessionAuth = () => supabase.auth.refreshSession();
export const onAuthStateChangeAuth = (
  callback: (event: any, session: any) => void,
): ReturnType<typeof supabase.auth.onAuthStateChange> => supabase.auth.onAuthStateChange(callback);
export const refreshIdentityRpc = () => supabase.rpc('refresh_my_identity');
export const signOutAuth = () => supabase.auth.signOut();

// ── Action handlers (full logic; take { setAuthError } like the MFA api) ─────
export const signUpAuth = async (
  email: string,
  password: string,
  metadata: Record<string, unknown> = {},
  { setAuthError }: AuthActionDeps,
) => {
  if (!supabase) throw new Error('Authentication is not configured');
  setAuthError(null);
  const {
    emailRedirectTo,
    ...profileMetadata
  }: Record<string, unknown> & {
    emailRedirectTo?: string;
  } = metadata || {};

  try {
    const result = await withRetry(() =>
      supabase.auth.signUp({
        email,
        password,
        options: {
          data: profileMetadata,
          ...(emailRedirectTo ? { emailRedirectTo } : {}),
        },
      }),
    );

    if (result.error) {
      const friendlyError = translateError(result.error);
      setAuthError(friendlyError);
      api.auditLog({
        action: 'signup_failure',
        status: 'failure',
        metadata: { email, error: result.error.message },
      });
      return { ...result, friendlyError };
    }

    if (isObfuscatedExistingUserSignUp(result)) {
      const existingUserError = new Error('User already registered');
      const friendlyError = translateError(existingUserError);
      setAuthError(friendlyError);
      api.auditLog({
        action: 'signup_existing_account',
        status: 'handled',
        metadata: { email },
      });
      return {
        data: null,
        error: existingUserError,
        friendlyError,
      };
    }

    // Send welcome email asynchronously so it doesn't block the UI
    const name = String(
      profileMetadata?.full_name || profileMetadata?.first_name || email.split('@')[0],
    );
    emailApi
      .sendWelcomeEmail(email, name)
      .catch((err) => console.error('Failed to send welcome email:', err));

    trackEvent('auth_signup_completed', { email, ...profileMetadata });

    return result;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    api.auditLog({
      action: 'signup_error',
      status: 'error',
      metadata: { email, error: err?.message || 'Unknown error' },
    });
    throw new Error(friendlyError);
  }
};

export const signInAuth = async (
  email: string,
  password: string,
  { setAuthError }: AuthActionDeps,
) => {
  if (!supabase) throw new Error('Authentication is not configured');
  setAuthError(null);

  try {
    const result = await withRetry(() => supabase.auth.signInWithPassword({ email, password }));

    if (result.error) {
      const friendlyError = translateError(result.error);
      setAuthError(friendlyError);
      api.auditLog({
        action: 'login_failure',
        status: 'failure',
        metadata: { email, error: result.error.message },
      });
      return { ...result, friendlyError };
    }
    return result;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    api.auditLog({
      action: 'login_error',
      status: 'error',
      metadata: { email, error: err?.message || 'Unknown error' },
    });
    throw new Error(friendlyError);
  }
};

export const resetPasswordAuth = async (email: string, { setAuthError }: AuthActionDeps) => {
  if (!supabase) throw new Error('Authentication is not configured');
  setAuthError(null);

  try {
    const result = await withRetry(() =>
      supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      }),
    );

    if (result.error) {
      const friendlyError = translateError(result.error);
      setAuthError(friendlyError);
      return { ...result, friendlyError };
    }
    return result;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }
};

export const signInWithOtpAuth = async (
  input:
    | string
    | { phone: string }
    | {
        email: string;
        options?: { shouldCreateUser?: boolean; emailRedirectTo?: string };
      },
  { setAuthError }: AuthActionDeps,
) => {
  if (!supabase) throw new Error('Authentication is not configured');
  if (typeof supabase.auth.signInWithOtp !== 'function') {
    console.error(
      '[Auth] supabase.auth.signInWithOtp is missing — check @supabase/supabase-js install / lockfile.',
    );
    throw new Error(
      'Email sign-in is not available in this browser build. Hard-refresh the page or reinstall dependencies.',
    );
  }
  setAuthError(null);

  const isPhone = typeof input === 'object' && input !== null && 'phone' in input && input.phone;
  const emailAddr =
    typeof input === 'string'
      ? input
      : typeof input === 'object' && input !== null && 'email' in input
        ? input.email
        : undefined;
  const phone = isPhone ? input.phone : undefined;
  const emailOptions =
    typeof input === 'object' && input !== null && 'options' in input && input.options
      ? input.options
      : undefined;

  try {
    let result;
    if (phone) {
      result = await withRetry(() => supabase.auth.signInWithOtp({ phone }));
    } else if (emailAddr) {
      result = await withRetry(() =>
        supabase.auth.signInWithOtp({
          email: emailAddr,
          options: {
            emailRedirectTo: emailOptions?.emailRedirectTo ?? `${window.location.origin}/login`,
            ...(typeof emailOptions?.shouldCreateUser === 'boolean'
              ? { shouldCreateUser: emailOptions.shouldCreateUser }
              : {}),
          },
        }),
      );
    } else {
      throw new Error('Email or phone is required');
    }

    if (result.error) {
      const friendlyError = translateError(result.error);
      setAuthError(friendlyError);
      return { ...result, friendlyError };
    }
    return result;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }
};

export const signInWithGoogleOAuthAuth = async (
  options: { redirectPath?: string } | undefined,
  { setAuthError }: AuthActionDeps,
) => {
  if (!supabase) throw new Error('Authentication is not configured');
  setAuthError(null);

  const path = options?.redirectPath ?? '/map';
  const redirectTo =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/oauth/callback?next=${encodeURIComponent(path)}`
      : '/auth/oauth/callback';

  try {
    const result = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { access_type: 'offline', prompt: 'consent' },
      },
    });

    if (result.error) {
      const friendlyError = translateError(result.error);
      setAuthError(friendlyError);
      return { ...result, friendlyError };
    }
    return result;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }
};

/**
 * Strip whitespace from a one-time code before it reaches Supabase.
 *
 * THE BUG THIS FIXES, because it is not obvious from either side alone. Our
 * auth email deliberately prints a six digit code split for readability
 * (`formatOtpForEmailDisplay` in supabase/functions/send-auth-email renders
 * 202215 as "202 215"). A person copies exactly what they were shown, pastes
 * it, and every OTP field in this app called `.trim()` on it, which removes
 * the ends and not the middle. Supabase then received "202 215" and answered
 * "Token has expired or is invalid", which sends the user hunting for a fresh
 * code that fails in exactly the same way.
 *
 * Fixed HERE rather than in the six call sites (LoginPage, createAccount,
 * staff login, invite accept, SaveBriefDoor, EmailCodeSignIn) because this is
 * the one function all of them reach Supabase through, and a rule applied at
 * the boundary cannot be forgotten by the next input someone adds.
 *
 * Whitespace only. Never strip letters: recovery and magiclink tokens are not
 * numeric, and a filter of `\D` would silently destroy them.
 */
export function normalizeOtpToken(token: string): string {
  return String(token ?? '').replace(/\s+/g, '');
}

export const verifyOtpAuth = async (
  identifier: string,
  token: string,
  type: 'magiclink' | 'email' | 'recovery' | 'sms' = 'magiclink',
  { setAuthError }: AuthActionDeps,
) => {
  if (!supabase) throw new Error('Authentication is not configured');
  setAuthError(null);

  try {
    const cleanToken = normalizeOtpToken(token);
    const payload =
      type === 'sms'
        ? { phone: identifier, token: cleanToken, type: 'sms' as const }
        : { email: identifier, token: cleanToken, type };

    const result = await supabase.auth.verifyOtp(payload);

    if (result.error) {
      const friendlyError = translateError(result.error);
      setAuthError(friendlyError);
      return { ...result, friendlyError };
    }
    return result;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }
};
// ── Enterprise SSO ───────────────────────────────────────────────────────────
// Moved to ./authSso.ts when the SSO work pushed this file over the modularity
// line. Re-exported here so every existing importer of @api/domains/auth keeps
// working and the split stays an internal detail.
export * from './authSso';
