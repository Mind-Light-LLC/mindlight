import { onboardingRecoveryApi } from '@api';
import type { CreateAccountInput } from './createAccountFlowTypes';
import { resumeStateFromCreateAccountInput } from './createAccountResumeState';

export function persistProvisioningRun(
  input: CreateAccountInput,
  createdAt?: string,
): Promise<{ ok: boolean; error?: string }> {
  return onboardingRecoveryApi.saveRun({
    stage: 'provisioning',
    nonprofitId: input.registryMatch?.id ?? null,
    payload: resumeStateFromCreateAccountInput(input, 'provisioning', createdAt),
  });
}

export function settleProvisioningRun(
  input: CreateAccountInput,
  destination: string,
): Promise<{ ok: boolean; error?: string } | { error: Error | null }> {
  if (destination !== '/access-pending') return onboardingRecoveryApi.completeRun();
  return onboardingRecoveryApi.saveRun({
    stage: 'access_pending',
    nonprofitId: input.registryMatch?.id ?? null,
    payload: resumeStateFromCreateAccountInput(input, 'provisioning'),
  });
}
