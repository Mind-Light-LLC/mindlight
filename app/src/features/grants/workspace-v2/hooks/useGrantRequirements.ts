/**
 * Extracted-requirements read hook for one grant application's Requirements stage
 * (React Query). Built on `createApiListHook`: an RLS-scoped read through `@api`,
 * keyed on `applicationId`, disabled when there is no id.
 *
 * Data access is ONLY via `@api` (`grantRequirementsApi`); this feature file never
 * imports `@lib/supabaseClient`. The read runs as the signed-in user under RLS;
 * there is no service-role path. This wave is read-only (no mutations here); the
 * rows are written by the intake flow in `useGrantNofoIntake`.
 */

import { grantRequirementsApi, type ExtractedRequirement } from '@api';
import { createApiListHook } from '@hooks/createApiListHook';
import { queryKeys } from '@lib/queryKeys';

export interface UseGrantRequirements {
  requirements: ExtractedRequirement[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

const useGrantRequirementsList = createApiListHook<ExtractedRequirement>({
  queryKey: (appId) => queryKeys.grants.requirements(appId),
  fetcher: (appId) => grantRequirementsApi.listForApplication(appId),
});

/**
 * Read the extracted requirements for one application. Returns an empty list and
 * does not query when `applicationId` is null / empty (the panel then shows its
 * honest empty state).
 */
export function useGrantRequirements(
  applicationId: string | null | undefined,
): UseGrantRequirements {
  const { items, loading, error, refetch } = useGrantRequirementsList(applicationId);
  return {
    requirements: items,
    loading,
    error,
    refetch,
  };
}
