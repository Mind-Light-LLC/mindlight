/**
 * Package-versions hook for one grant application's Review and Approval stage
 * (React Query). Built on `createApiListHook` for the RLS-scoped read through
 * `@api` (keyed on `applicationId`, disabled when there is no id); the `lock`
 * mutation mints one immutable version and invalidates this application's
 * versions cache on success, then emits a guarded audit event.
 *
 * Data access is ONLY via `@api` (`grantPackageVersionsApi`); this feature file
 * never imports `@lib/supabaseClient`. Reads and the lock write run as the
 * signed-in user under RLS; there is no service-role path. A locked version is
 * immutable, so there is no update or delete counterpart. `locked_by` is stamped
 * from the session inside the @api module, so it is not threaded here.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { grantAuditEventsApi, grantPackageVersionsApi, type PackageVersion } from '@api';
import { createApiListHook } from '@hooks/createApiListHook';
import { queryKeys } from '@lib/queryKeys';
import { shortPackageHash } from '../grant/export';

/** Fields the lock affordance collects; org and application scope are threaded in. */
export interface LockPackageInput {
  package_hash: string;
  answers_snapshot?: Record<string, unknown> | null;
  approval_summary?: Record<string, unknown> | null;
}

export interface UseGrantPackageVersions {
  versions: PackageVersion[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  /** Lock one immutable version for this application under RLS. Resolves to the row. */
  lock: (input: LockPackageInput) => Promise<PackageVersion | null>;
  /** True while a lock write is in flight (for disabling controls). */
  saving: boolean;
}

const useGrantPackageVersionsList = createApiListHook<PackageVersion>({
  queryKey: (appId) => queryKeys.grants.packageVersions(appId),
  fetcher: (appId) => grantPackageVersionsApi.listForApplication(appId),
});

/**
 * Read and lock the package versions for one application, newest-first.
 * `nonprofitId` is required for the org-scoped, RLS-checked insert; the read keys
 * only on `applicationId`. Returns an empty list and does not query when
 * `applicationId` is null / empty (the panel then shows its honest empty state).
 */
export function useGrantPackageVersions(
  applicationId: string | null | undefined,
  nonprofitId?: string | null,
): UseGrantPackageVersions {
  const queryClient = useQueryClient();
  const appId = applicationId ?? '';
  const {
    items: versions,
    loading,
    error,
    refetch,
    queryKey,
  } = useGrantPackageVersionsList(applicationId);

  const lockMutation = useMutation({
    mutationFn: async (input: LockPackageInput): Promise<PackageVersion | null> => {
      if (!appId) throw new Error('No application selected');
      if (!nonprofitId) throw new Error('No organization in scope');
      const { data, error: lockError } = await grantPackageVersionsApi.lockVersion({
        application_id: appId,
        nonprofit_id: nonprofitId,
        package_hash: input.package_hash,
        answers_snapshot: input.answers_snapshot ?? null,
        approval_summary: input.approval_summary ?? null,
      });
      if (lockError) throw new Error(lockError.message);
      // Additive, guarded audit emit: record the lock as an 'approval' event with a
      // lock summary. A failure warns once and never surfaces as a lock error; the
      // version insert has already succeeded here.
      if (data) {
        try {
          await grantAuditEventsApi.recordEvent({
            application_id: appId,
            nonprofit_id: nonprofitId,
            event_type: 'approval',
            summary: `Package locked as version ${data.version} (hash ${shortPackageHash(data.packageHash)}).`,
            actor_id: data.lockedBy,
            detail: { version: data.version, package_hash: data.packageHash },
          });
        } catch (auditErr) {
          console.warn('[useGrantPackageVersions] audit emit skipped:', auditErr);
        }
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  return {
    versions,
    loading,
    error,
    refetch,
    lock: (input) => lockMutation.mutateAsync(input),
    saving: lockMutation.isPending,
  };
}
