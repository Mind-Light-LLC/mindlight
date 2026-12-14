import type { NavigateFunction } from 'react-router';
import type { Dispatch, SetStateAction } from 'react';
import { adminApi } from '@api';
import type { CreateAccountAttempt } from './useCreateAccountAttempt';
import { CLAIM_PROFILE_DRAFT_KEY, stageSelectedNonprofitForClaim } from '@lib/claimFlow';
import { dashboardPathFor } from '@lib/dashboardPathFor';
import { resolvePortfolioHeuristicClient } from '@lib/portfolioOnboardingHeuristics';
import {
  finishCreateAccountProvisioning,
  type ClaimBlockedContext,
  type ProvisionRefusal,
} from './createAccountProvisioning';
import { normalizeSignupWebsiteUrl } from '../utils/normalizeSignupWebsiteUrl';
import { startMissionLedgerBootstrap } from './startMissionLedgerBootstrap';
import {
  buildStagedNonprofit,
  splitFullName,
  stagePhilOnboardingPrompt,
} from './createAccountStaging';
import type {
  ClaimantSnapshot,
  CreateAccountInput,
  CreateAccountPhase,
} from './createAccountFlowTypes';

type ProfileFetch = (
  uid?: string | null,
  options?: { silent?: boolean },
) => Promise<Record<string, unknown> | null>;

export type ProvisionCreateAccountDeps = {
  attempt: CreateAccountAttempt;
  navigate: NavigateFunction;
  fetchProfile: ProfileFetch;
  setClaimBlockedContext: Dispatch<SetStateAction<ClaimBlockedContext | null>>;
  setClaimantSnapshot: Dispatch<SetStateAction<ClaimantSnapshot | null>>;
  setError: (s: string) => void;
  setPhase: Dispatch<SetStateAction<CreateAccountPhase>>;
};

export type ProvisionCreateAccountOutcome =
  | { kind: 'navigated'; destination: string }
  | { kind: 'claim_blocked' }
  | { kind: 'form_retry'; message: string; refusal?: ProvisionRefusal };

/**
 * After the user is authenticated (session + user id), link or provision the nonprofit and
 * land the user directly in their workspace at `/dashboard/:id` in
 * `verification_status = 'unverified'` (or handle claim-blocked). The 9-step
 * verification wizard route remains registered at `/workspace-verification/:id` for staff use.
 */
export async function provisionCreateAccountWorkspace(
  input: CreateAccountInput,
  claimantUserId: string,
  claimantAccessToken: string | null,
  deps: ProvisionCreateAccountDeps,
): Promise<ProvisionCreateAccountOutcome> {
  const {
    attempt,
    navigate,
    fetchProfile,
    setClaimBlockedContext,
    setClaimantSnapshot,
    setError,
    setPhase,
  } = deps;
  attempt.assertCurrent(claimantUserId);

  const heuristic = resolvePortfolioHeuristicClient(input.positionTitle);
  const orchestration = {
    portfolio: {
      ...heuristic,
      portfolioSummary: `${input.fullName} — ${heuristic.jobTitle} at ${input.nonprofitName}.`,
      nonprofitName: input.nonprofitName,
      fullName: input.fullName,
      positionTitle: input.positionTitle,
    },
    nonprofitEnrichment: null as null,
    orchestration: { aiEnriched: false, model: 'client-heuristic' as const },
  };

  const { firstName, lastName } = splitFullName(input.fullName);
  const portfolio = orchestration.portfolio;

  const stagedNonprofit = buildStagedNonprofit(
    input.registryMatch,
    input.nonprofitName.trim(),
    input.einRaw.trim(),
    orchestration.nonprofitEnrichment,
    input.nonprofitWebsiteUrl,
  );
  stageSelectedNonprofitForClaim(stagedNonprofit);

  try {
    localStorage.setItem(
      CLAIM_PROFILE_DRAFT_KEY,
      JSON.stringify({
        firstName,
        lastName: lastName || firstName,
        email: input.email.trim(),
        role: portfolio.jobTitle,
        department: portfolio.department,
        departmentSource: 'auto',
        adminIntent: portfolio.adminIntent,
        accountReady: false,
        authUserId: claimantUserId,
        authMethod: 'email_otp',
        portfolioSummary: portfolio.portfolioSummary,
        nonprofitId: stagedNonprofit.id,
        positionTitle: input.positionTitle,
        fullName: input.fullName.trim(),
      }),
    );
  } catch {
    /* ignore quota */
  }

  const claimantId = claimantUserId;

  const registrySource: string | null = input.registryMatch?.source ?? null;
  const registryEin = (input.registryMatch?.ein ?? '').trim();
  const shouldProvisionFromEin =
    input.entryMode === 'ein_not_listed' ||
    (input.entryMode === 'workspace_list' && registrySource !== 'mindlight');
  const provisionEin =
    input.entryMode === 'ein_not_listed' ? input.einRaw.trim() : registryEin || input.einRaw.trim();
  const normalizedCountry = input.country?.trim() || undefined;
  const registryCity = input.registryMatch?.city?.trim() || undefined;
  const registryState = input.registryMatch?.state?.trim() || undefined;
  const registryDescription = input.registryMatch?.description?.trim() || undefined;
  const registryLogoUrl = input.registryMatch?.logo_url?.trim() || undefined;

  const provisioning = await finishCreateAccountProvisioning({
    accessToken: claimantAccessToken,
    claimantEmail: input.email.trim(),
    claimantId,
    fetchProfile: (uid, options) => attempt.run(() => fetchProfile(uid, options)),
    fullName: input.fullName.trim(),
    positionTitle: input.positionTitle.trim(),
    nonprofitId: shouldProvisionFromEin ? null : stagedNonprofit.id,
    linkExistingNonprofit: (params, options) =>
      attempt.run(() => adminApi.linkCreateAccountExistingNonprofit(params, options)),
    provisionFromEin: shouldProvisionFromEin
      ? {
          ein: provisionEin,
          workEmail: input.email.trim(),
          organizationName: input.nonprofitName.trim(),
          websiteUrl: normalizeSignupWebsiteUrl(input.nonprofitWebsiteUrl.trim()) ?? undefined,
          // Decides which identifier format the server accepts and which
          // jurisdiction resolution gets stamped on the new organization.
          country: normalizedCountry,
        }
      : null,
    createAccountProvisionFromEin: (params, options) =>
      attempt.run(() =>
        adminApi.createAccountProvisionFromEin(
          {
            ...params,
            allowUnregistered: provisionEin === '',
            ...(normalizedCountry ? { country: normalizedCountry } : {}),
            ...(registryCity ? { city: registryCity } : {}),
            ...(registryState ? { state: registryState } : {}),
            ...(registryDescription ? { description: registryDescription } : {}),
            ...(registryLogoUrl ? { logoUrl: registryLogoUrl } : {}),
          },
          options,
        ),
      ),
    verifyDashboardReadiness: (params, options) =>
      attempt.run(() => adminApi.verifyDashboardReadiness(params, options)),
  });
  attempt.assertCurrent();

  if (!provisioning.ok) {
    if (import.meta.env.DEV) {
      console.error('[create-account] provisioning failed', {
        entryMode: input.entryMode,
        nonprofitId: stagedNonprofit.id,
        message: provisioning.message,
        claimBlocked: provisioning.claimBlocked ?? null,
      });
    }
    if (provisioning.claimBlocked) {
      // Pass the token explicitly: this runs in the post-signup window where
      // auth.getSession() may not have settled, and submit-join-request now
      // rejects an unauthenticated caller instead of trusting the body.
      const joinRequest = await attempt.run<{ data: unknown; error: unknown }>(() =>
        adminApi.submitJoinRequest(
          {
            claimantId,
            nonprofitId: provisioning.claimBlocked.nonprofitId,
            claimantEmail: input.email.trim(),
            claimantName: input.fullName.trim(),
            claimantRole: input.positionTitle.trim(),
            adminIntent: false,
          },
          { accessToken: claimantAccessToken },
        ),
      );

      if ((joinRequest.data as { success?: boolean } | null)?.success) {
        navigate('/access-pending', {
          replace: true,
          state: {
            nonprofitId: provisioning.claimBlocked.nonprofitId,
            nonprofitName: stagedNonprofit.name,
            logoUrl: stagedNonprofit.logo_url || null,
          },
        });
        return { kind: 'navigated' as const, destination: '/access-pending' };
      }

      setClaimantSnapshot({
        claimantId,
        email: input.email.trim(),
        fullName: input.fullName.trim(),
        positionTitle: input.positionTitle.trim(),
        adminIntent: portfolio.adminIntent,
      });
      setClaimBlockedContext(provisioning.claimBlocked);
      setError(
        joinRequest.error instanceof Error
          ? joinRequest.error.message
          : 'Mind Light could not request access automatically.',
      );
      setPhase('claim_blocked');
      return { kind: 'claim_blocked' as const };
    }
    setError(provisioning.message);
    setPhase('form');
    return { kind: 'form_retry', message: provisioning.message, refusal: provisioning.refusal };
  }

  stagePhilOnboardingPrompt({
    fullName: input.fullName.trim(),
    nonprofitName: input.nonprofitName.trim(),
    positionTitle: input.positionTitle.trim(),
    email: input.email.trim(),
  });

  // MISSION LEDGER. Compose the org's mission, pillars, aspirations, and voice
  // profile from public data (IRS BMF + the org's own website) so Phil has
  // something real to ground on from the first turn instead of a generic voice.
  // Deliberately not awaited: the crawl is bounded but slow, and the user
  // navigates on the next line. A lost run is recovered by the review route,
  // which composes the starter itself when it finds the tables empty.
  startMissionLedgerBootstrap({
    nonprofitId: provisioning.nonprofitId,
    accessToken: claimantAccessToken,
    websiteUrl: normalizeSignupWebsiteUrl(input.nonprofitWebsiteUrl.trim()),
    ein: provisionEin,
  });
  // Frictionless entry (WS1): land the new nonprofit directly in its workspace
  // instead of routing through the 9-step verification wizard. Provisioning has
  // already confirmed dashboard readiness (active owner, admin, and team bindings
  // plus a resolved dashboard identity), and the org stays in
  // `verification_status = 'unverified'` for the trust gate to read. The wizard
  // route remains registered for staff onboarding at `/workspace-verification/<id>`.
  const destination =
    typeof provisioning.dashboardPath === 'string' && provisioning.dashboardPath.length > 0
      ? provisioning.dashboardPath
      : typeof provisioning.nonprofitId === 'string' && provisioning.nonprofitId.length > 0
        ? dashboardPathFor(provisioning.nonprofitId)
        : '/create-account';

  navigate(destination, { replace: true });
  return { kind: 'navigated' as const, destination };
}
