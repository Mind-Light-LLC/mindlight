/**
 * Resolves the Mind Light claimant identity during create-account:
 *   1. Try signUp. If Supabase returns a fresh user + session → "created".
 *   2. If Supabase says the email is already registered, fall back to signIn
 *      with the same password. If it works → "signed_in".
 *   3. If the password doesn't match → "needs_password" so the UI can prompt
 *      the user to enter their real password (or start a reset).
 */

type SessionLike = { access_token?: string | null } | null | undefined;

export type SignUpResponse = {
  data?: { user?: { id?: string } | null; session?: SessionLike };
  error?: Error | null;
  friendlyError?: string;
};

export type SignInResponse = {
  data?: { user?: { id?: string } | null; session?: SessionLike };
  error?: Error | null;
  friendlyError?: string;
};

export type SignUpFn = (
  email: string,
  password: string,
  metadata?: Record<string, string | boolean | undefined>,
) => Promise<SignUpResponse>;

export type SignInFn = (email: string, password: string) => Promise<SignInResponse>;

export type ResolveClaimantResult =
  | {
      kind: 'created' | 'signed_in';
      claimantId: string;
      hasSession: boolean;
      /**
       * Access token lifted straight from the signUp/signIn response. Callers
       * should pass this to follow-up edge-function invocations because
       * `supabase.auth.getSession()` is briefly null in the moments after
       * sign-up — relying on it caused "Auth session missing!" regressions.
       */
      accessToken: string | null;
      existingAccount: boolean;
    }
  | {
      kind: 'verify_email';
      claimantId: string;
      existingAccount: false;
    }
  | {
      kind: 'needs_password';
      message: string;
    }
  | {
      kind: 'error';
      message: string;
    };

export function isExistingUserSignUpError(error: Error | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    msg.includes('user already registered') ||
    msg.includes('already registered') ||
    msg.includes('already been registered')
  );
}

export interface ResolveClaimantInput {
  email: string;
  password: string;
  signupMetadata: Record<string, string | boolean | undefined>;
  signUp: SignUpFn;
  signIn: SignInFn;
}

/**
 * Attempts sign-up; falls back to sign-in if the email is already registered.
 * The caller decides what to do with each resulting kind.
 */
export async function resolveClaimantIdentity(
  input: ResolveClaimantInput,
): Promise<ResolveClaimantResult> {
  const { email, password, signupMetadata, signUp, signIn } = input;

  const signup = await signUp(email, password, signupMetadata);

  if (!signup?.error) {
    const claimantId = signup?.data?.user?.id || '';
    const session = signup?.data?.session ?? null;
    const accessToken = session?.access_token?.trim() || null;
    const hasSession = Boolean(accessToken);
    if (!claimantId) {
      return {
        kind: 'error',
        message:
          signup?.friendlyError ||
          'Mind Light could not finish creating your account. Please try again.',
      };
    }
    if (!hasSession) {
      return { kind: 'verify_email', claimantId, existingAccount: false };
    }
    return {
      kind: 'created',
      claimantId,
      hasSession: true,
      accessToken,
      existingAccount: false,
    };
  }

  if (!isExistingUserSignUpError(signup.error)) {
    return {
      kind: 'error',
      message:
        signup.friendlyError || signup.error.message || 'Could not create your Mind Light account.',
    };
  }

  // Existing account. Try to sign them in with the password they just typed.
  const signin = await signIn(email, password);

  if (signin?.error) {
    return {
      kind: 'needs_password',
      message:
        signin.friendlyError ||
        'An account with this email already exists on Mind Light. Enter your existing password to continue.',
    };
  }

  const claimantId = signin?.data?.user?.id || '';
  if (!claimantId) {
    return {
      kind: 'needs_password',
      message:
        'An account with this email already exists on Mind Light. Enter your existing password to continue.',
    };
  }

  const signinSession = signin?.data?.session ?? null;
  const signinAccessToken = signinSession?.access_token?.trim() || null;

  return {
    kind: 'signed_in',
    claimantId,
    hasSession: Boolean(signinAccessToken),
    accessToken: signinAccessToken,
    existingAccount: true,
  };
}
