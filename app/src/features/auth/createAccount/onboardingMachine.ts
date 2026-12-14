import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';

/**
 * Explicit onboarding states for create-account → dashboard.
 * Any UI path should map to one of these; otherwise treat as `unknown`.
 */
export const ONBOARDING_MACHINE_STATES = [
  'search',
  'orchestrate',
  'signup',
  'linked',
  'readiness_verified',
  'dashboard_open',
] as const;

export type OnboardingMachineState = (typeof ONBOARDING_MACHINE_STATES)[number];

export function isKnownOnboardingMachineState(value: string): value is OnboardingMachineState {
  return (ONBOARDING_MACHINE_STATES as readonly string[]).includes(value);
}

/**
 * Nonprofit-row onboarding lifecycle — mirrors the `nonprofits.onboarding_status`
 * column and the edge-function `deriveOnboardingStatus()` helper. This is a
 * distinct axis from the wizard states above: the machine states track the
 * *user's* path through create-account; this tracks the *organization row*.
 */
export const NONPROFIT_ONBOARDING_STATUSES = ['listed', 'claim_pending', 'claimed'] as const;

export type NonprofitOnboardingStatus = (typeof NONPROFIT_ONBOARDING_STATUSES)[number];

/** Shown in the progress list while `phase === 'progress'` (indices 0–3). */
export const CREATE_ACCOUNT_PROGRESS_STEPS = [
  { id: 'orchestrate' as const, label: 'Orchestrating your workspace profile' },
  { id: 'signup' as const, label: 'Creating your Mind Light account' },
  { id: 'linked' as const, label: 'Linking your organization workspace' },
  { id: 'readiness_verified' as const, label: 'Verifying dashboard access' },
] as const;

export type RegistryLinkBlockReason = 'no_selection' | 'missing_ein' | 'workspace_claimed';

/**
 * A row is linkable when:
 *   • It's an unclaimed Mind Light workspace (fast-path `link-existing` call), OR
 *   • It's a public-registry match carrying a registration identifier (we
 *     auto-provision the workspace from it at submit time, same result, one call).
 *
 * Rows with **no identifier** are blocked because we cannot provision a workspace
 * without one. Claimed Mind Light rows are blocked so users can't hijack an
 * existing owner's workspace; they should request access instead.
 *
 * NOTE ON THE FIELD NAME. `row.ein` holds whatever registration number the source
 * carries, not necessarily an EIN: for a non-US organization it is a Business
 * Number, an ABN, or a charity number, stored in the same column by design. The
 * check here is only "is there an identifier at all", which is country-agnostic;
 * the FORMAT is validated per jurisdiction server-side, where the registry lives.
 */
export function federatedRowLinkBlockReason(
  row: FederatedNonprofit | null,
): RegistryLinkBlockReason | null {
  if (!row) return 'no_selection';
  if (row.source === 'mindlight' && row.owner_id) return 'workspace_claimed';
  if (row.source !== 'mindlight' && !(row.ein && row.ein.trim())) return 'missing_ein';
  return null;
}

export function isFederatedRowLinkableForSignup(row: FederatedNonprofit | null): boolean {
  return federatedRowLinkBlockReason(row) === null;
}

export function linkBlockReasonToUserMessage(reason: RegistryLinkBlockReason): string {
  switch (reason) {
    case 'no_selection':
      return 'Select your nonprofit from the search results.';
    case 'missing_ein':
      return "This public-registry match doesn't list a registration number, so we can't provision a workspace from it. Use Add your nonprofit to enter it manually.";
    case 'workspace_claimed':
      return 'This organization already has a workspace on Mind Light — continue to request access from an admin.';
    default:
      return 'This organization cannot be linked from this flow right now.';
  }
}

/** Short label for list rows (typeahead). */
export function federatedRowSignupBadge(row: FederatedNonprofit): {
  tone: 'linkable' | 'claimed' | 'blocked';
  text: string;
} {
  if (row.source === 'mindlight' && row.owner_id) {
    return { tone: 'claimed', text: 'Has administrator' };
  }
  if (row.source !== 'mindlight' && !(row.ein && row.ein.trim())) {
    return { tone: 'blocked', text: 'No EIN on file' };
  }
  return { tone: 'linkable', text: 'Available to claim' };
}

export function resolveUiMachineState(input: {
  phase: 'form' | 'progress';
  activeStepIndex: number;
  departing: boolean;
}): OnboardingMachineState | 'unknown' {
  if (input.departing) return 'dashboard_open';
  if (input.phase === 'form') return 'search';
  if (input.activeStepIndex < 0 || input.activeStepIndex > 3) return 'unknown';
  const byIndex: readonly OnboardingMachineState[] = [
    'orchestrate',
    'signup',
    'linked',
    'readiness_verified',
  ] as const;
  return byIndex[input.activeStepIndex] ?? 'unknown';
}

export function machineStateHeadline(state: OnboardingMachineState | 'unknown'): string {
  switch (state) {
    case 'search':
      return 'Organization: enter your nonprofit name, add EIN, then verify your work email';
    case 'orchestrate':
      return 'Orchestrate: building your workspace context';
    case 'signup':
      return 'Sign up: creating your account';
    case 'linked':
      return 'Linked: attaching your account to the workspace';
    case 'readiness_verified':
      return 'Readiness: verifying dashboard access';
    case 'dashboard_open':
      return 'Dashboard: opening your workspace';
    case 'unknown':
      return 'Unexpected onboarding state';
    default:
      return 'Unexpected onboarding state';
  }
}
