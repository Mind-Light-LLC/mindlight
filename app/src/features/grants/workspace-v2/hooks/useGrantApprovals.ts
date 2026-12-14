/**
 * Approval-events hook for one grant application's Review and Approval stage
 * (React Query). Built on `createApiListHook` for the RLS-scoped read through
 * `@api` (keyed on `applicationId`, disabled when there is no id); the write
 * mirrors the mutation-hook pattern and invalidates this application's approval
 * cache on success.
 *
 * Data access is ONLY via `@api` (`grantApprovalsApi`); this feature file never
 * imports `@lib/supabaseClient`. Reads and the sign-off write run as the signed-in
 * user under RLS; there is no service-role path. The log is append-only, so there
 * is no update or delete counterpart.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  grantApprovalsApi,
  grantAuditEventsApi,
  type ApprovalDecision,
  type ApprovalEvent,
  type ApprovalEventInsert,
  type ReviewerRole,
} from '@api';
import { createApiListHook } from '@hooks/createApiListHook';
import { queryKeys } from '@lib/queryKeys';

const REVIEWER_ROLE_LABELS: Record<ReviewerRole, string> = {
  grants_lead: 'Grants lead',
  program: 'Program',
  finance: 'Finance',
  executive: 'Executive',
};

const DECISION_VERBS: Record<ApprovalDecision, string> = {
  approved: 'approved',
  changes_requested: 'requested changes on',
  rejected: 'rejected',
};

export interface UseGrantApprovals {
  events: ApprovalEvent[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  /** Append one sign-off event, then invalidate the approval cache. */
  recordEvent: (row: ApprovalEventInsert) => Promise<void>;
  /** True while a sign-off write is in flight (for disabling the control). */
  saving: boolean;
}

const useGrantApprovalsList = createApiListHook<ApprovalEvent>({
  queryKey: (appId) => queryKeys.grants.approvals(appId),
  fetcher: (appId) => grantApprovalsApi.listForApplication(appId),
});

/**
 * Read and append the approval events for one application. Returns an empty list
 * and does not query when `applicationId` is null / empty (the panel then shows its
 * honest empty state).
 */
export function useGrantApprovals(applicationId: string | null | undefined): UseGrantApprovals {
  const queryClient = useQueryClient();
  const { items: events, loading, error, refetch, queryKey } = useGrantApprovalsList(applicationId);

  const recordMutation = useMutation({
    mutationFn: async (row: ApprovalEventInsert): Promise<void> => {
      const { error: recordError } = await grantApprovalsApi.recordEvent(row);
      if (recordError) throw new Error(recordError.message);
      // Additive, guarded audit emit: record one approval event carrying the role,
      // decision, and signing actor. A failure warns once and never surfaces as a
      // sign-off error; the primary approval write has already succeeded here.
      try {
        await grantAuditEventsApi.recordEvent({
          application_id: row.application_id,
          nonprofit_id: row.nonprofit_id,
          event_type: 'approval',
          actor_id: row.actor_id,
          summary: `${REVIEWER_ROLE_LABELS[row.reviewer_role]} ${DECISION_VERBS[row.decision]} the application.`,
          detail: { reviewer_role: row.reviewer_role, decision: row.decision },
        });
      } catch (auditErr) {
        console.warn('[useGrantApprovals] audit emit skipped:', auditErr);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  return {
    events,
    loading,
    error,
    refetch,
    recordEvent: (row) => recordMutation.mutateAsync(row),
    saving: recordMutation.isPending,
  };
}
