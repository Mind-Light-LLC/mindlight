/**
 * Audit-events read hook for one grant application's Audit stage (React Query).
 * Mirrors the read half of `useGrantApprovals`: an RLS-scoped read through `@api`
 * (`grantAuditEventsApi`), keyed on `applicationId`, disabled when there is no id.
 *
 * There is NO write half here. The audit emits live in the governed write hooks
 * (`useGrantNofoIntake` for ingestion + eligibility, `useGrantApprovals` for the
 * sign-off), not in this read hook, so the panel stays a pure reader.
 *
 * Data access is ONLY via `@api`; this feature file never imports
 * `@lib/supabaseClient`. The read runs as the signed-in user under RLS; there is no
 * service-role path. The feed is ordered newest-first at the source, so the panel
 * does not re-sort.
 */

import { useQuery } from '@tanstack/react-query';
import { grantAuditEventsApi, type AuditEvent } from '@api';
import { queryKeys } from '@lib/queryKeys';

export interface UseGrantAuditEvents {
  events: AuditEvent[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

/**
 * Read the audit events for one application, newest-first. Returns an empty list
 * and does not query when `applicationId` is null / empty (the panel then shows its
 * honest empty state).
 */
export function useGrantAuditEvents(applicationId: string | null | undefined): UseGrantAuditEvents {
  const appId = applicationId ?? '';
  const enabled = Boolean(appId);

  const listQuery = useQuery({
    queryKey: queryKeys.grants.audit(appId),
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<AuditEvent[]> => {
      const { data, error } = await grantAuditEventsApi.listForApplication(appId);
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
