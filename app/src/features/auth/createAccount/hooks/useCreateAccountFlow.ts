import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { useNavigate, type NavigateFunction } from 'react-router';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { adminApi } from '@api';
import type { ClaimBlockedContext } from './createAccountProvisioning';
import {
  establishSessionAfterCreateAccountOtp,
  sendCreateAccountEmailOtp,
} from './createAccountEmailOtpRun';
import type {
  CreateAccountInput,
  CreateAccountPhase,
  ClaimantSnapshot,
  SignUpResponse,
} from './createAccountFlowTypes';
import {
  clearCreateAccountResumeState,
  inputFromCreateAccountResumeState,
  readCreateAccountResumeState,
  resumeStateFromCreateAccountInput,
  writeCreateAccountResumeState,
} from './createAccountResumeState';
import { persistProvisioningRun } from './createAccountRecovery';
import { useCreateAccountAttempt } from './useCreateAccountAttempt';
import { useCreateAccountProvisioningRun } from './useCreateAccountProvisioningRun';

export type { CreateAccountPhase, ClaimantSnapshot } from './createAccountFlowTypes';
export type { ProvisionRefusal } from './createAccountProvisioning';
export type { CreateAccountProgressStage } from './useCreateAccountProvisioningRun';

export interface UseCreateAccountFlowOptions {
  /** Intercept workspace entry while preserving the full server destination. */
  onProvisioned?: (nonprofitId: string, destination: string) => void;
}

export function useCreateAccountFlow(options?: UseCreateAccountFlowOptions) {
  const navigate = useNavigate();
  const onProvisioned = options?.onProvisioned;
  const provisionNavigate = useMemo<NavigateFunction>(() => {
    if (!onProvisioned) return navigate;
    return ((to: unknown, navOptions?: unknown) => {
      if (typeof to === 'string' && to.startsWith('/dashboard/')) {
        const id = to.slice('/dashboard/'.length).split(/[/?#]/)[0];
        if (id) {
          onProvisioned(id, to);
          return;
        }
      }
      (navigate as (t: unknown, o?: unknown) => void)(to, navOptions);
    }) as NavigateFunction;
  }, [navigate, onProvisioned]);
  const { fetchProfile } = useProfile() as {
    fetchProfile: (
      uid?: string | null,
      options?: { silent?: boolean },
    ) => Promise<Record<string, unknown> | null>;
  };
  const { signInWithOtp, verifyOtp, clearAuthError, user } = useAuth() as {
    signInWithOtp: (args: {
      email: string;
      options?: { shouldCreateUser?: boolean; emailRedirectTo?: string };
    }) => Promise<SignUpResponse>;
    verifyOtp: (email: string, code: string, type: 'email') => Promise<SignUpResponse>;
    clearAuthError?: () => void;
    user?: { id?: string } | null;
  };
  const attempts = useCreateAccountAttempt(user?.id ?? null);
  const resumeState = useMemo(() => readCreateAccountResumeState(), []);
  const resumedInput = useMemo(() => inputFromCreateAccountResumeState(resumeState), [resumeState]);
  const [phase, setPhase] = useState<CreateAccountPhase>(
    resumeState?.stage === 'otp_code' ? 'otp_code' : 'form',
  );
  const [error, setError] = useState('');
  const [otpEmail, setOtpEmail] = useState(resumeState?.email ?? '');
  const [claimBlockedContext, setClaimBlockedContext] = useState<ClaimBlockedContext | null>(null);
  const [claimantSnapshot, setClaimantSnapshot] = useState<ClaimantSnapshot | null>(null);
  const [pendingInput, setPendingInput] = useState<CreateAccountInput | null>(resumedInput);
  const provisioning = useCreateAccountProvisioningRun({
    attempts,
    resumeState,
    resumedInput,
    claimantId: user?.id,
    navigate: provisionNavigate,
    fetchProfile,
    setClaimBlockedContext,
    setClaimantSnapshot,
    setError,
    setPhase,
  });
  const { clearStatus, reset, remember, run, setProgressStage } = provisioning;

  const startEmailOtpCreateAccount = useCallback(
    async (input: CreateAccountInput) => {
      const attempt = attempts.begin();
      if (!attempt.isCurrent()) return;
      setError('');
      reset();
      setPhase('progress');
      try {
        clearAuthError?.();
        const sent = await attempt.run(() => sendCreateAccountEmailOtp(input.email, signInWithOtp));
        if (sent.ok === false) {
          setError(sent.message);
          setPhase('form');
          return;
        }
        setPendingInput(input);
        setOtpEmail(input.email.trim().toLowerCase());
        writeCreateAccountResumeState(resumeStateFromCreateAccountInput(input, 'otp_code'));
        setPhase('otp_code');
      } catch (error) {
        if (!attempt.isCurrent()) return;
        setError(error instanceof Error ? error.message : 'Could not send verification code.');
        setPhase('form');
      }
    },
    [attempts, clearAuthError, reset, signInWithOtp],
  );

  const resendCreateAccountOtp = useCallback(async () => {
    const attempt = attempts.capture();
    if (!attempt.isCurrent()) return;
    if (!pendingInput) throw new Error('Submit the form again to request a code.');
    clearAuthError?.();
    try {
      const sent = await attempt.run(() =>
        sendCreateAccountEmailOtp(pendingInput.email, signInWithOtp),
      );
      if (sent.ok === false) throw new Error(sent.message);
    } catch (error) {
      if (attempt.isCurrent()) throw error;
    }
  }, [attempts, pendingInput, signInWithOtp, clearAuthError]);

  const submitVerificationCodeAndProvision = useCallback(
    async (code: string) => {
      const staged = pendingInput;
      const emailForOtp = otpEmail.trim().toLowerCase();
      if (!staged || !emailForOtp) throw new Error('Start over from the create-account form.');
      const attempt = attempts.begin({ establishingSession: true });
      if (!attempt.isCurrent()) return;
      clearAuthError?.();
      setPhase('progress');
      setError('');
      clearStatus();
      setProgressStage('verifying_access');
      writeCreateAccountResumeState(
        resumeStateFromCreateAccountInput(staged, 'provisioning', resumeState?.createdAt),
      );
      try {
        const session = await establishSessionAfterCreateAccountOtp(
          staged,
          emailForOtp,
          code,
          verifyOtp,
          fetchProfile,
          attempt,
        );
        attempt.assertCurrent(session.claimantId);
        remember(staged, session.claimantId, session.accessToken);
        await attempt.run(() => persistProvisioningRun(staged, resumeState?.createdAt));
        await run(staged, session.claimantId, session.accessToken, attempt);
      } catch (error) {
        if (!attempt.isCurrent()) return;
        setPhase('otp_code');
        setProgressStage(null);
        const message = error instanceof Error ? error.message : 'Verification failed.';
        setError(message);
        throw error instanceof Error ? error : new Error(message);
      }
    },
    [
      attempts,
      pendingInput,
      otpEmail,
      clearAuthError,
      clearStatus,
      setProgressStage,
      resumeState?.createdAt,
      verifyOtp,
      fetchProfile,
      remember,
      run,
    ],
  );

  const resetToForm = useCallback(() => {
    attempts.invalidate();
    clearAuthError?.();
    setPhase('form');
    setError('');
    setOtpEmail('');
    setClaimBlockedContext(null);
    setClaimantSnapshot(null);
    setPendingInput(null);
    reset();
    clearCreateAccountResumeState();
  }, [attempts, clearAuthError, reset]);

  useLayoutEffect(() => {
    if (!attempts.consumeIdentityChange()) return;
    resetToForm();
    setError('Your signed-in account changed. Request a new code to continue.');
  }, [attempts, resetToForm]);

  const dismissProvisionRefusal = useCallback(() => {
    attempts.invalidate();
    clearStatus();
    setError('');
  }, [attempts, clearStatus]);

  const submitJoinRequestForBlockedClaim = useCallback(async () => {
    if (!claimBlockedContext || !claimantSnapshot) {
      return { ok: false as const, message: 'No pending join request is available.' };
    }
    const attempt = attempts.capture();
    try {
      attempt.assertCurrent(claimantSnapshot.claimantId);
      setError('');
      const { data, error: joinError } = await attempt.run<{ data: unknown; error: unknown }>(() =>
        adminApi.submitJoinRequest({
          claimantId: claimantSnapshot.claimantId,
          nonprofitId: claimBlockedContext.nonprofitId,
          claimantEmail: claimantSnapshot.email,
          claimantName: claimantSnapshot.fullName,
          claimantRole: claimantSnapshot.positionTitle,
          adminIntent: claimantSnapshot.adminIntent,
        }),
      );
      if (joinError || !(data as { success?: boolean } | null)?.success) {
        const message =
          joinError instanceof Error
            ? joinError.message
            : 'Mind Light could not send your access request.';
        setError(message);
        return { ok: false as const, message };
      }
      setPhase('claim_requested');
      return { ok: true as const };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Mind Light could not send your access request.';
      if (attempt.isCurrent()) setError(message);
      return { ok: false as const, message };
    }
  }, [attempts, claimBlockedContext, claimantSnapshot]);

  return {
    phase,
    error,
    otpEmail,
    claimBlockedContext,
    claimantSnapshot,
    provisionRefusal: provisioning.provisionRefusal,
    progressStage: provisioning.progressStage,
    runCreateFlow: startEmailOtpCreateAccount,
    submitVerificationCodeAndProvision,
    retryProvisioning: async () => {
      clearAuthError?.();
      return provisioning.retryProvisioning();
    },
    dismissProvisionRefusal,
    resendCreateAccountOtp,
    backFromOtpToForm: resetToForm,
    submitJoinRequestForBlockedClaim,
    resetError: () => setError(''),
    clearResumeState: clearCreateAccountResumeState,
    resetToForm,
  };
}
