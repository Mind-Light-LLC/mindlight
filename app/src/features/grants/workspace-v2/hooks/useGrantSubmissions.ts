/**
 * Submissions hook for one grant application's Submit and Export stage (React
 * Query). Built on `createApiListHook` for the RLS-scoped list read through
 * `@api` (keyed on `applicationId`, disabled when there is no id). The `record`
 * mutation writes one submission and invalidates this application's submissions
 * cache on success.
 *
 * Data access is ONLY via `@api` (`grantSubmissionsApi`); this feature file never
 * imports `@lib/supabaseClient`. All reads and writes run as the signed-in user
 * under RLS; there is no service-role path. `actor_id` is stamped from the session
 * inside the @api module, so it is not threaded here.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { grantSubmissionsApi, type Submission, type SubmissionInsert } from '@api';
import { createApiListHook } from '@hooks/createApiListHook';
import { queryKeys } from '@lib/queryKeys';

/** Fields the record affordance collects; org and application scope are threaded in. */
export interface RecordSubmissionInput {
  method: SubmissionInsert['method'];
  package_hash: string;
  confirmation_number?: string | null;
  submitted_at?: string;
}

export interface UseGrantSubmissions {
  submissions: Submission[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  /** Record one submission for this application under RLS. Resolves to the row. */
  record: (input: RecordSubmissionInput) => Promise<Submission | null>;
  /** True while a record write is in flight (for disabling controls). */
  saving: boolean;
}

const useGrantSubmissionsList = createApiListHook<Submission>({
  queryKey: (appId) => queryKeys.grants.submissions(appId),
  fetcher: (appId) => grantSubmissionsApi.listForApplication(appId),
});

/**
 * Read and record the submissions for one application, newest-first. `nonprofitId`
 * is required for the org-scoped, RLS-checked insert; the read keys only on
 * `applicationId`. Returns an empty list and does not query when `applicationId` is
 * null / empty (the panel then shows its honest empty state).
 */
export function useGrantSubmissions(
  applicationId: string | null | undefined,
  nonprofitId?: string | null,
): UseGrantSubmissions {
  const queryClient = useQueryClient();
  const appId = applicationId ?? '';
  const {
    items: submissions,
    loading,
    error,
    refetch,
    queryKey,
  } = useGrantSubmissionsList(applicationId);

  const recordMutation = useMutation({
    mutationFn: async (input: RecordSubmissionInput): Promise<Submission | null> => {
      if (!appId) throw new Error('No application selected');
      if (!nonprofitId) throw new Error('No organization in scope');
      const payload: SubmissionInsert = {
        application_id: appId,
        nonprofit_id: nonprofitId,
        method: input.method,
        package_hash: input.package_hash,
        confirmation_number: input.confirmation_number ?? null,
        submitted_at: input.submitted_at,
      };
      const { data, error: recordError } = await grantSubmissionsApi.record(payload);
      if (recordError) throw new Error(recordError.message);
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  return {
    submissions,
    loading,
    error,
    refetch,
    record: (input) => recordMutation.mutateAsync(input),
    saving: recordMutation.isPending,
  };
}
