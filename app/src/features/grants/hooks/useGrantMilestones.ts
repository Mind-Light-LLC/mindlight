/**
 * useGrantMilestones (Wave 2) — lightweight read hook for grant_milestones
 * ordered by order_index. This is distinct from the workspace-v2 hook of the
 * same name, which covers grant_application_milestones and includes mutations.
 *
 * This hook is read-only and fetches from grant_milestones (the section-linked
 * milestone table) rather than the separate application milestone table.
 *
 * NOTE: grant_milestones is not yet in the generated Database type. Replace
 * GrantMilestone with the generated Row type once types:supabase is run.
 */

import { useQuery } from '@tanstack/react-query';
import { grantsApi } from '@api';

/**
 * Interim row type for grant_milestones.
 * Replace with Database['public']['Tables']['grant_milestones']['Row']
 * once npm run types:supabase has run against the live schema.
 */
export interface GrantMilestone {
  id: string;
  application_id: string;
  nonprofit_id: string;
  order_index: number;
  title: string;
  kind: string;
  due_date: string | null;
  status: string;
  source: string;
  source_context: string | null;
  created_at: string;
  updated_at: string;
}

export interface UseGrantMilestonesResult {
  milestones: GrantMilestone[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export const milestonesQueryKey = (applicationId: string) =>
  ['grants', 'wave2-milestones', applicationId] as const;

export function useGrantMilestones(
  applicationId: string | null | undefined,
): UseGrantMilestonesResult {
  const id = applicationId ?? '';
  const enabled = Boolean(id);

  const query = useQuery({
    queryKey: milestonesQueryKey(id),
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<GrantMilestone[]> => {
      const { data, error } = await grantsApi.listMilestones(id);
      if (error)
        throw new Error((error as { message?: string }).message ?? 'Failed to load milestones');
      if (!Array.isArray(data)) return [];
      return data as GrantMilestone[];
    },
  });

  return {
    milestones: query.data ?? [],
    loading: query.isLoading,
    error: (query.error as Error | null)?.message ?? null,
    refetch: () => {
      void query.refetch();
    },
  };
}
