/**
 * Org-wide audit-events read hook for the Governance Audit Log (React Query).
 * Mirrors `useGrantAuditEvents`, but reads every application's events for the
 * signed-in org through `@api` (`grantAuditEventsApi.listForOrg`), keyed on
 * `nonprofitId`, disabled when there is no id.
 *
 * There is NO write half here. The audit emits live in the governed write hooks
 * (`useGrantNofoIntake`, `useGrantApprovals`), not in this read hook, so the feed
 * stays a pure reader.
 *
 * Data access is ONLY via `@api`; this feature file never imports
 * `@lib/supabaseClient`. The read runs as the signed-in user under RLS; there is no
 * service-role path. The feed is ordered newest-first at the source, so the
 * component does not re-sort.
 */

import { useQuery } from '@tanstack/react-query';
import { grantAuditEventsApi, type AuditEvent } from '@api';
import { queryKeys } from '@lib/queryKeys';

export interface UseOrgGrantAuditEvents {
  events: AuditEvent[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

/**
 * Read every audit event for one organization, newest-first. Returns an empty list
 * and does not query when `nonprofitId` is null / empty (the component then shows
 * its honest empty state).
 */
export function useOrgGrantAuditEvents(
  nonprofitId: string | null | undefined,
): UseOrgGrantAuditEvents {
  const orgId = nonprofitId ?? '';
  const enabled = Boolean(orgId);

  const listQuery = useQuery({
    queryKey: queryKeys.grants.orgAudit(orgId),
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<AuditEvent[]> => {
      const { data, error } = await grantAuditEventsApi.listForOrg(orgId);
      if (error) throw new Error(error.message);
      return data;
    },
  });

  return {
    events: listQuery.data ?? [],
    loading: listQuery.isLoading,
    error: (listQuery.error as Error | null)?.message ?? null,
    refetch: () => {
      void listQuery.refetch();
    },
  };
}
