/**
 * Eligibility-decisions read hook for one grant application's Eligibility stage
 * (React Query). Built on `createApiListHook`: an RLS-scoped read through `@api`,
 * keyed on `applicationId`, disabled when there is no id.
 *
 * Data access is ONLY via `@api` (`grantEligibilityDecisionsApi`); this feature
 * file never imports `@lib/supabaseClient`. The read runs as the signed-in user
 * under RLS; there is no service-role path. This wave is read-only here; the rows
 * are written by the intake flow in `useGrantNofoIntake`.
 */

import { grantEligibilityDecisionsApi, type EligibilityDecision } from '@api';
import { createApiListHook } from '@hooks/createApiListHook';
import { queryKeys } from '@lib/queryKeys';

export interface UseGrantEligibilityDecisions {
  decisions: EligibilityDecision[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

const useGrantEligibilityDecisionsList = createApiListHook<EligibilityDecision>({
  queryKey: (appId) => queryKeys.grants.eligibilityDecisions(appId),
  fetcher: (appId) => grantEligibilityDecisionsApi.listForApplication(appId),
});

/**
 * Read the eligibility decisions for one application. Returns an empty list and
 * does not query when `applicationId` is null / empty (the panel then falls back
 * to its trail-only view).
 */
export function useGrantEligibilityDecisions(
  applicationId: string | null | undefined,
): UseGrantEligibilityDecisions {
  const { items, loading, error, refetch } = useGrantEligibilityDecisionsList(applicationId);
  return {
    decisions: items,
    loading,
    error,
    refetch,
  };
}
