import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import type { CreateAccountInput } from './createAccountFlowTypes';

const CREATE_ACCOUNT_RESUME_KEY = 'mindlight_create_account_resume';
const RESUME_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type CreateAccountEntryMode = 'workspace_list' | 'ein_not_listed';

export type CreateAccountResumeState = {
  email: string;
  fullName: string;
  positionTitle: string;
  createdAt: string;
  /** Present after list pick or after first successful provision (for readiness polling). */
  nonprofitId?: string;
  entryMode?: CreateAccountEntryMode;
  ein?: string;
  organizationName?: string;
  country?: string;
  nonprofitWebsiteUrl?: string;
  registryMatch?: FederatedNonprofit | null;
  stage?: 'otp_code' | 'provisioning';
};

export function inputFromCreateAccountResumeState(
  state: CreateAccountResumeState | null,
): CreateAccountInput | null {
  if (!state?.organizationName || !state.entryMode) return null;
  return {
    fullName: state.fullName,
    nonprofitName: state.organizationName,
    positionTitle: state.positionTitle,
    email: state.email,
    registryMatch: state.registryMatch ?? null,
    entryMode: state.entryMode,
    einRaw: state.ein ?? '',
    country: state.country ?? '',
    nonprofitWebsiteUrl: state.nonprofitWebsiteUrl ?? '',
  };
}

export function resumeStateFromCreateAccountInput(
  input: CreateAccountInput,
  stage: NonNullable<CreateAccountResumeState['stage']>,
  createdAt = new Date().toISOString(),
): CreateAccountResumeState {
  return {
    email: input.email.trim().toLowerCase(),
    fullName: input.fullName.trim(),
    positionTitle: input.positionTitle.trim(),
    createdAt,
    nonprofitId: input.registryMatch?.id,
    entryMode: input.entryMode,
    ein: input.einRaw.trim(),
    organizationName: input.nonprofitName.trim(),
    country: input.country,
    nonprofitWebsiteUrl: input.nonprofitWebsiteUrl,
    registryMatch: input.registryMatch,
    stage,
  };
}

export function readCreateAccountResumeState(): CreateAccountResumeState | null {
  try {
    const raw = window.sessionStorage.getItem(CREATE_ACCOUNT_RESUME_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CreateAccountResumeState;
    const createdAt = Date.parse(parsed.createdAt);
    if (!parsed.email || !parsed.fullName || !Number.isFinite(createdAt)) return null;
    if (Date.now() - createdAt > RESUME_TTL_MS) {
      clearCreateAccountResumeState();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeCreateAccountResumeState(state: CreateAccountResumeState): void {
  try {
    window.sessionStorage.setItem(CREATE_ACCOUNT_RESUME_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable in private browsing. The active run still works.
  }
}

export function clearCreateAccountResumeState(): void {
  try {
    window.sessionStorage.removeItem(CREATE_ACCOUNT_RESUME_KEY);
  } catch {
    // Best-effort cleanup only.
  }
}
