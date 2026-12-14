/**
 * useGrantSections — React Query hook for grant_application_sections.
 *
 * Reads sections for one application ordered by order_index. All data access
 * goes through @api; this hook never imports supabaseClient directly.
 *
 * NOTE: grant_application_sections is not yet in the generated Database type
 * (src/types/supabase.ts). The scaffoldWorkspace method in grantsApi already
 * interacts with this table via supabase directly. When types:supabase is run
 * after the table is formally registered, replace GrantSection with the
 * generated Row type.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { grantsApi } from '@api';
export type SectionKind =
  'narrative' | 'formatting' | 'financial' | 'personnel' | 'data_table' | 'attachment';

export type SectionStatus = 'not_started' | 'drafting' | 'in_review' | 'done';

/**
 * Interim row type for grant_application_sections.
 * Replace with Database['public']['Tables']['grant_application_sections']['Row']
 * once npm run types:supabase has run against the live schema.
 */
export interface GrantSection {
  id: string;
  application_id: string;
  nonprofit_id: string;
  order_index: number;
  title: string;
  question_text: string | null;
  draft_content: string | null;
  page_limit: number | null;
  /**
   * The funder's length cap, in CHARACTERS. Named for the column it comes from.
   *
   * This was declared `word_limit` while the table's column has been
   * `char_limit` since the 2026-06-22 workspace migration, so `select('*')`
   * never returned the field the UI read and every length cap silently resolved
   * to undefined: no budget rule, no over-limit warning, on every section.
   */
  char_limit: number | null;
  kind: SectionKind;
  status: SectionStatus;
  source_context: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UseGrantSectionsResult {
  sections: GrantSection[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

/** Query key for sections of one application. */
export const sectionQueryKey = (applicationId: string) =>
  ['grants', 'sections', applicationId] as const;

export function useGrantSections(applicationId: string | null | undefined): UseGrantSectionsResult {
  const id = applicationId ?? '';
  const enabled = Boolean(id);

  const query = useQuery({
    queryKey: sectionQueryKey(id),
    enabled,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<GrantSection[]> => {
      const { data, error } = await grantsApi.listSections(id);
      if (error)
        throw new Error((error as { message?: string }).message ?? 'Failed to load sections');
      if (!Array.isArray(data)) return [];
      return data as GrantSection[];
    },
  });

  return {
    sections: query.data ?? [],
    loading: query.isLoading,
    error: (query.error as Error | null)?.message ?? null,
    refetch: () => {
      void query.refetch();
    },
  };
}

/** Expose invalidation so sibling mutations can bust the cache. */
export function useSectionCacheInvalidator(applicationId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: sectionQueryKey(applicationId) });
  };
}
