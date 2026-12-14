/**
 * Milestones hook for one grant application's Timeline (React Query). Built on
 * `createApiListHook` for the RLS-scoped list read through `@api`; the create,
 * update, and delete mutations mirror the existing mutation-hook pattern and
 * invalidate this application's milestone cache on success.
 *
 * Data access is ONLY via `@api` (`grantMilestonesApi`); this features file never
 * imports `@lib/supabaseClient`. All writes run as the signed-in user under RLS;
 * there is no service-role path. Phase 1 writes `source: 'human'` only (set
 * inside the API module).
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  grantMilestonesApi,
  type GrantApplicationMilestone,
  type CreateGrantMilestoneInput,
  type UpdateGrantMilestonePatch,
} from '@api';
import { createApiListHook } from '@hooks/createApiListHook';
import { queryKeys } from '@lib/queryKeys';

/** Fields the Add affordance collects; org and application scope are threaded in. */
export interface NewMilestoneInput {
  title: string;
  due_date?: string | null;
  owner_profile_id?: string | null;
  sort_order?: number;
}

export interface UseGrantMilestones {
  milestones: GrantApplicationMilestone[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  create: (input: NewMilestoneInput) => Promise<void>;
  update: (id: string, patch: UpdateGrantMilestonePatch) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Persist a new ordering by writing sort_order for each changed milestone. */
  reorder: (updates: ReadonlyArray<{ id: string; sort_order: number }>) => Promise<void>;
  /** True while any write is in flight (for disabling controls). */
  saving: boolean;
}

const useGrantMilestonesList = createApiListHook<GrantApplicationMilestone>({
  queryKey: (appId) => queryKeys.grants.milestones(appId),
  fetcher: (appId) => grantMilestonesApi.listForApplication(appId),
});

/**
 * Read and mutate the milestones for one application. `nonprofitId` is required
 * for create (the insert is org-scoped and RLS-checked); reads and the other
 * mutations key only on `applicationId`.
 */
export function useGrantMilestones(
  applicationId: string | null | undefined,
  nonprofitId?: string | null,
): UseGrantMilestones {
  const queryClient = useQueryClient();
  const appId = applicationId ?? '';
  const {
    items: milestones,
    loading,
    error,
    refetch,
    queryKey,
  } = useGrantMilestonesList(applicationId);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey });
  };

  const createMutation = useMutation({
    mutationFn: async (input: NewMilestoneInput): Promise<void> => {
      if (!appId) throw new Error('No application selected');
      if (!nonprofitId) throw new Error('No organization in scope');
      const payload: CreateGrantMilestoneInput = {
        nonprofit_id: nonprofitId,
        application_id: appId,
        title: input.title,
        due_date: input.due_date ?? null,
        owner_profile_id: input.owner_profile_id ?? null,
        sort_order: input.sort_order,
      };
      const { error: createError } = await grantMilestonesApi.create(payload);
      if (createError) throw new Error(createError.message);
    },
    onSuccess: invalidate,
  });

  const updateMutation = useMutation({
    mutationFn: async (vars: { id: string; patch: UpdateGrantMilestonePatch }): Promise<void> => {
      const { error: updateError } = await grantMilestonesApi.update(vars.id, vars.patch);
      if (updateError) throw new Error(updateError.message);
    },
    onSuccess: invalidate,
  });

  const removeMutation = useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const { error: removeError } = await grantMilestonesApi.remove(id);
      if (removeError) throw new Error(removeError.message);
    },
    onSuccess: invalidate,
  });

  const reorderMutation = useMutation({
    mutationFn: async (
      updates: ReadonlyArray<{ id: string; sort_order: number }>,
    ): Promise<void> => {
      const results = await Promise.all(
        updates.map((u) => grantMilestonesApi.update(u.id, { sort_order: u.sort_order })),
      );
      for (const result of results) {
        if (result.error) throw new Error(result.error.message);
      }
    },
    onSuccess: invalidate,
  });

  return {
    milestones,
    loading,
    error,
    refetch,
    create: (input) => createMutation.mutateAsync(input),
    update: (id, patch) => updateMutation.mutateAsync({ id, patch }),
    remove: (id) => removeMutation.mutateAsync(id),
    reorder: (updates) => reorderMutation.mutateAsync(updates),
    saving:
      createMutation.isPending ||
      updateMutation.isPending ||
      removeMutation.isPending ||
      reorderMutation.isPending,
  };
}
