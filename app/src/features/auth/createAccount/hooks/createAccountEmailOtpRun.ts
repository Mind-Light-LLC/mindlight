import { legalAssentApi } from '@api/domains/legalAssent';
import type { CreateAccountAttempt } from './useCreateAccountAttempt';
import { isAuthConfigured, updateUserAuth } from '@api/domains/auth';
import { resolvePortfolioHeuristicClient } from '@lib/portfolioOnboardingHeuristics';
import { raceWithTimeout } from '@lib/boundedWait';
import { splitFullName } from './createAccountStaging';

import type { CreateAccountInput } from './createAccountFlowTypes';

/**
 * Ceiling on the GoTrue round-trips ("Send my code" / "Verify and continue").
 * Neither call had one, so a stalled auth service froze the CTA with no exit.
 */
const OTP_CALL_TIMEOUT_MS = 15_000;

type VerifyOtpResult = {
  data?: {
    session?: unknown;
    user?: { id?: string } | null;
  } | null;
  error?: { message?: string } | null;
  friendlyError?: string;
} | null;

function sessionAccessToken(session: unknown): string | null {
  if (
    session &&
    typeof session === 'object' &&
    'access_token' in session &&
    typeof (session as { access_token?: unknown }).access_token === 'string'
  ) {
    const t = (session as { access_token: string }).access_token.trim();
    return t || null;
  }
  return null;
}

/**
 * Send an email OTP for create-account. New users are created when they verify the code
 * (`shouldCreateUser: true`); existing users receive a sign-in code to the same inbox.
 */
export async function sendCreateAccountEmailOtp(
  email: string,
  signInWithOtp: (args: {
    email: string;
    options?: { shouldCreateUser?: boolean; emailRedirectTo?: string };
  }) => Promise<VerifyOtpResult>,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { ok: false, message: 'Enter a valid work email address.' };
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  // Bounded: "Send my code" had no exit while this call was in flight, so a
  // stalled auth service left the button spinning forever. Resending is
  // idempotent, so timing out and asking the user to retry loses nothing.
  const result = await raceWithTimeout(
    signInWithOtp({
      email: normalized,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: `${origin}/create-account`,
      },
    }),
    OTP_CALL_TIMEOUT_MS,
    () => ({
      error: new Error('otp_send_timeout'),
      friendlyError: 'We could not reach the sign-in service. Check your connection and retry.',
    }),
  );
  if (result?.error) {
    return {
      ok: false,
      message:
        result.friendlyError || result.error?.message || 'Could not send a verification code.',
    };
  }
  return { ok: true };
}

function buildClaimantUserMetadata(input: CreateAccountInput): Record<string, string> {
  const heuristic = resolvePortfolioHeuristicClient(input.positionTitle);
  const { firstName, lastName } = splitFullName(input.fullName);
  return {
    full_name: input.fullName.trim(),
    first_name: firstName,
    last_name: lastName,
    role: 'nonprofit_admin',
    job_title: heuristic.jobTitle,
    signup_nonprofit_name: input.nonprofitName.trim(),
    portfolio_team_role: heuristic.teamRoleKey,
  };
}

/** Verifies OTP, syncs user_metadata, refreshes profile. Throws on invalid code or missing user. */
export async function establishSessionAfterCreateAccountOtp(
  input: CreateAccountInput,
  otpEmail: string,
  code: string,
  verifyOtp: (email: string, token: string, type: 'email') => Promise<VerifyOtpResult>,
  fetchProfile: (
    uid?: string | null,
    options?: { silent?: boolean },
  ) => Promise<Record<string, unknown> | null>,
  attempt: CreateAccountAttempt,
): Promise<{ claimantId: string; accessToken: string | null }> {
  const normalizedEmail = otpEmail.trim().toLowerCase();
  // Bounded for the same reason as the send: the code stays valid, so timing
  // out and letting the user press "Verify and continue" again loses nothing.
  const result = await attempt.run(() =>
    raceWithTimeout(verifyOtp(normalizedEmail, code, 'email'), OTP_CALL_TIMEOUT_MS, () => ({
      error: new Error('otp_verify_timeout'),
      friendlyError:
        'Verifying is taking too long. Check your connection and press Verify again; your code is still valid.',
    })),
  );
  if (result?.error) {
    throw new Error(
      result.friendlyError ||
        result.error?.message ||
        'Invalid or expired code. Request a new one.',
    );
  }

  const sess = result?.data?.session ?? null;
  const accessToken = sessionAccessToken(sess);
  const claimantIdRaw = result?.data?.user?.id;
  const claimantId = typeof claimantIdRaw === 'string' ? claimantIdRaw : '';
  if (!claimantId) {
    throw new Error(
      'Mind Light could not establish your session. Request a new code and try again.',
    );
  }
  attempt.assertCurrent(claimantId);

  if (isAuthConfigured()) {
    const { error: metaErr } = await attempt.run(() =>
      updateUserAuth({
        data: buildClaimantUserMetadata(input),
      }),
    );
    if (metaErr && import.meta.env.DEV) {
      console.warn('[create-account] updateUser metadata', metaErr);
    }
  }

  // The person ticked the assent box on the chain's email step. Record it now
  // that a user id exists. Non-fatal by design: an unrecorded acceptance is a
  // recoverable evidence gap, a thrown error here strands a verified session
  // mid-provisioning.
  const { error: assentError } = await attempt.run(() =>
    legalAssentApi.recordSignupAssent(claimantId, 'onboarding-chain'),
  );
  if (assentError) {
    console.error('[create-account] legal assent not recorded', assentError.message);
  }

  await attempt.run(() => fetchProfile(claimantId, { silent: true }));

  return { claimantId, accessToken };
}
