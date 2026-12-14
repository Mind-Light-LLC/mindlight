import { useCallback, useEffect, useRef, useState } from 'react';
import type { NavigateFunction, NavigateOptions, To } from 'react-router';
import {
  provisionCreateAccountWorkspace,
  type ProvisionCreateAccountDeps,
  type ProvisionCreateAccountOutcome,
} from './provisionCreateAccountWorkspace';
import type { CreateAccountInput } from './createAccountFlowTypes';
import type { ProvisionRefusal } from './createAccountProvisioning';
import type { CreateAccountResumeState } from './createAccountResumeState';
import type { CreateAccountAttempt, CreateAccountAttempts } from './useCreateAccountAttempt';
import { settleProvisioningRun } from './createAccountRecovery';

export type CreateAccountProgressStage =
  'verifying_access' | 'preparing_workspace' | 'workspace_ready';

type Options = Omit<ProvisionCreateAccountDeps, 'attempt'> & {
  attempts: CreateAccountAttempts;
  resumeState: CreateAccountResumeState | null;
  resumedInput: CreateAccountInput | null;
  claimantId?: string;
};
type Session = { staged: CreateAccountInput; claimantId: string; accessToken: string | null };

export function useCreateAccountProvisioningRun({
  attempts,
  resumeState,
  resumedInput,
  claimantId,
  navigate,
  fetchProfile,
  setClaimBlockedContext,
  setClaimantSnapshot,
  setError,
  setPhase,
}: Options) {
  const [provisionRefusal, setProvisionRefusal] = useState<ProvisionRefusal | null>(null);
  const [progressStage, setProgressStage] = useState<CreateAccountProgressStage | null>(null);
  const retrySession = useRef<Session | null>(null);
  const resumed = useRef(false);
  const clearStatus = useCallback(() => {
    setProvisionRefusal(null);
    setProgressStage(null);
  }, []);
  const reset = useCallback(() => {
    clearStatus();
    retrySession.current = null;
    resumed.current = true;
  }, [clearStatus]);
  const remember = useCallback((staged: CreateAccountInput, id: string, token: string | null) => {
    retrySession.current = { staged, claimantId: id, accessToken: token };
  }, []);
  const showFailure = useCallback(
    (error: unknown) => {
      const message = error instanceof Error ? error.message : 'Could not prepare this workspace.';
      setError(message);
      setPhase('form');
      setProvisionRefusal({ code: 'provision_failed', message });
      setProgressStage(null);
    },
    [setError, setPhase],
  );

  const run = useCallback(
    async (
      staged: CreateAccountInput,
      id: string,
      token: string | null,
      attempt: CreateAccountAttempt,
    ): Promise<ProvisionCreateAccountOutcome | null> => {
      let settlement: Promise<unknown> | null = null;
      try {
        attempt.assertCurrent(id);
        setProgressStage('preparing_workspace');
        const finishNavigation = ((to: To | number, options?: NavigateOptions) => {
          attempt.assertCurrent();
          if (typeof to === 'string') {
            settlement = settleProvisioningRun(staged, to);
            void settlement.catch(() => undefined);
          }
          return typeof to === 'number' ? navigate(to) : navigate(to, options);
        }) as NavigateFunction;
        const outcome = await provisionCreateAccountWorkspace(staged, id, token, {
          attempt,
          navigate: finishNavigation,
          fetchProfile,
          setClaimBlockedContext,
          setClaimantSnapshot,
          setError,
          setPhase,
        });
        if (outcome.kind === 'navigated') {
          await settlement;
          if (attempt.isCurrent()) setProgressStage('workspace_ready');
        } else {
          attempt.assertCurrent();
          if (outcome.kind === 'form_retry') {
            setError(outcome.message);
            setPhase('form');
            setProvisionRefusal(
              outcome.refusal ?? { code: 'provision_failed', message: outcome.message },
            );
            setProgressStage(null);
          }
        }
        return outcome;
      } catch (error) {
        if (!attempt.isCurrent()) return null;
        throw error;
      }
    },
    [navigate, fetchProfile, setClaimBlockedContext, setClaimantSnapshot, setError, setPhase],
  );

  useEffect(() => {
    if (resumed.current || resumeState?.stage !== 'provisioning' || !resumedInput || !claimantId)
      return;
    resumed.current = true;
    remember(resumedInput, claimantId, null);
    setPhase('progress');
    const attempt = attempts.begin();
    void run(resumedInput, claimantId, null, attempt).catch((error: unknown) => {
      if (attempt.isCurrent()) showFailure(error);
    });
  }, [
    attempts,
    claimantId,
    remember,
    resumeState?.stage,
    resumedInput,
    run,
    setPhase,
    showFailure,
  ]);

  const retryProvisioning = useCallback(async () => {
    const session = retrySession.current;
    if (!session) {
      clearStatus();
      setPhase('form');
      return false;
    }
    const attempt = attempts.begin();
    clearStatus();
    setError('');
    setPhase('progress');
    try {
      const outcome = await run(session.staged, session.claimantId, session.accessToken, attempt);
      return outcome?.kind === 'navigated';
    } catch (error) {
      if (attempt.isCurrent()) showFailure(error);
      return false;
    }
  }, [attempts, clearStatus, run, setError, setPhase, showFailure]);

  return {
    provisionRefusal,
    progressStage,
    setProgressStage,
    clearStatus,
    reset,
    remember,
    run,
    retryProvisioning,
  };
}
