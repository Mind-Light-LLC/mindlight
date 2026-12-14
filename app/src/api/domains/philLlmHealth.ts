import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PHIL LLM HEALTH DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Covers: 15-minute Phil LLM call health rollup and the org-admin role
 * gate for viewing the admin telemetry widget.
 *
 * Backed by:
 *   - public.get_phil_llm_health(nonprofit_id_in text)
 *   - public.is_phil_llm_health_viewer(nonprofit_id_in text)
 *
 * Both RPCs are SECURITY DEFINER and enforce the
 * owner | admin | executive_director role check on nonprofit_team.
 *
 * Inline types live here until the next `npm run types:supabase` regen
 * after the 20260601070000_phil_llm_calls migration is applied. They match
 * the SQL signatures verbatim.
 */

export type PhilLlmHealthSnapshot = {
  nonprofit_id: string;
  success_count: number;
  failure_count: number;
  total_count: number;
  /** 0..1 ratio. 1 when total_count is zero. */
  success_rate: number;
  /** USD estimate; recompute downstream when canonical pricing lands. */
  total_cost_usd_estimate: number;
  /** Map of bucket name (or 'success') to count of calls in the 15-minute window. */
  bucket_breakdown: Record<string, number>;
};

export const philLlmHealthApi = {
  /**
   * Fetch the 15-minute health rollup for one nonprofit. Returns null when
   * the org has had zero calls in the window, or when the caller is not an
   * org admin (the RPC raises 42501 in that case).
   */
  fetch: async (nonprofitId: string): Promise<PhilLlmHealthSnapshot | null> => {
    if (!nonprofitId) return null;
    const { data, error } = await api.supabase.rpc('get_phil_llm_health', {
      nonprofit_id_in: nonprofitId,
    });
    if (error) {
      throw new Error(`get_phil_llm_health failed: ${error.message}`);
    }
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) return null;
    const row = rows[0] as Record<string, unknown>;
    return {
      nonprofit_id: String(row.nonprofit_id ?? nonprofitId),
      success_count: Number(row.success_count ?? 0),
      failure_count: Number(row.failure_count ?? 0),
      total_count: Number(row.total_count ?? 0),
      success_rate: Number(row.success_rate ?? 0),
      total_cost_usd_estimate: Number(row.total_cost_usd_estimate ?? 0),
      bucket_breakdown:
        row.bucket_breakdown && typeof row.bucket_breakdown === 'object'
          ? (row.bucket_breakdown as Record<string, number>)
          : {},
    };
  },

  /**
   * Returns true when the caller has owner | admin | executive_director on
   * the given nonprofit. Used by the route component to render the widget
   * vs the "not authorized" pane without a round-trip to the heavier fetch.
   */
  isViewer: async (nonprofitId: string): Promise<boolean> => {
    if (!nonprofitId) return false;
    const { data, error } = await api.supabase.rpc('is_phil_llm_health_viewer', {
      nonprofit_id_in: nonprofitId,
    });
    if (error) {
      throw new Error(`is_phil_llm_health_viewer failed: ${error.message}`);
    }
    return data === true;
  },
};
