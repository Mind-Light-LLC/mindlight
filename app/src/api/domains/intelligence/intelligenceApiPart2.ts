import api from '@api/client';
import type { IntelligenceApiGetter } from './intelligenceApiTypes';

export function intelligenceApiMethodsPart2(get: IntelligenceApiGetter) {
  return {
    // ── ImpactSearch™ v3 — Anticipatory Search Intelligence ─────────────

    /**
     * Record a search result click — teaches ImpactRank what matters.
     * Called when a user clicks on a nonprofit from search results.
     */
    trackSearchClick: (queryId: string, nonprofitId: string) =>
      api.rpc('record_search_click', { p_query_id: queryId, p_nonprofit_id: nonprofitId }),

    /**
     * Get a user's search history (for personalization / suggestions).
     */
    getSearchHistory: (profileId: string, limit = 20) =>
      api.query('search_queries', (q: any) =>
        q
          .select('id, query, intent, result_count, created_at')
          .eq('profile_id', profileId)
          .order('created_at', { ascending: false })
          .limit(limit),
      ),

    /**
     * Get typeahead search suggestions (query suggestions, not results).
     * Uses the get_search_suggestions RPC for fast prefix matching.
     */
    getSearchSuggestions: (prefix: string, profileId: string | null = null) =>
      api.rpc('get_search_suggestions', {
        prefix: prefix?.trim()?.toLowerCase() || '',
        p_profile_id: profileId,
        limit_count: 8,
      }),

    getPhilUserProfile: async (profileId: string) => {
      const primary = await api.supabase
        .from('phil_user_profiles')
        .select('*')
        .eq('profile_id', profileId)
        .maybeSingle();

      if (!primary.error && primary.data) {
        return { data: primary.data, error: null };
      }

      const fallback = await api.supabase
        .from('profiles')
        .select('id, full_name, email')
        .eq('id', profileId)
        .maybeSingle();

      if (fallback.error || !fallback.data) {
        return { data: null, error: fallback.error || primary.error };
      }

      return {
        data: {
          profile_id: fallback.data.id,
          display_name: fallback.data.full_name || fallback.data.email || 'User',
          communication_preferences: {},
          tone_profile: {},
          response_shape: {},
          accessibility_prefs: {},
          interaction_summary: null,
        },
        error: null,
      };
    },

    upsertPhilUserProfile: (payload: Record<string, unknown>) =>
      api.upsert('phil_user_profiles', payload, { onConflict: 'profile_id' }),

    getPhilMemberContext: async (nonprofitId: string, profileId: string) => {
      const primary = await api.supabase
        .from('phil_member_contexts')
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .eq('profile_id', profileId)
        .maybeSingle();

      if (!primary.error && primary.data) {
        return { data: primary.data, error: null };
      }

      const fallback = await api.supabase
        .from('nonprofit_team')
        .select('id, nonprofit_id, profile_id, role')
        .eq('nonprofit_id', nonprofitId)
        .eq('profile_id', profileId)
        .maybeSingle();

      if (fallback.error || !fallback.data) {
        return { data: null, error: fallback.error || primary.error };
      }

      return {
        data: {
          nonprofit_id: nonprofitId,
          profile_id: profileId,
          team_member_id: fallback.data.id,
          role_summary: fallback.data.role ? fallback.data.role.replace(/_/g, ' ') : null,
          responsibilities: [],
          typical_tasks: [],
          support_preferences: {},
          interaction_summary: null,
          last_daily_greeting_on: null,
          last_greeting_variant_key: null,
        },
        error: null,
      };
    },

    upsertPhilMemberContext: (payload: Record<string, unknown>) =>
      api.upsert('phil_member_contexts', payload, { onConflict: 'nonprofit_id,profile_id' }),

    listPhilTasks: async (nonprofitId: string, filters: Record<string, unknown> = {}) => {
      let query = api.supabase
        .from('phil_tasks')
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .order('updated_at', { ascending: false });

      if (filters.assistantKey) query = query.eq('assistant_key', filters.assistantKey);
      if (filters.profileId) query = query.eq('profile_id', filters.profileId);
      if (filters.conversationId) query = query.eq('conversation_id', filters.conversationId);
      if (filters.status) query = query.eq('status', filters.status);

      const { data, error } = await query;
      return { data: data || [], error };
    },

    getPhilTask: async (id: string) => {
      const { data, error } = await api.supabase
        .from('phil_tasks')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      return { data, error };
    },

    createPhilTask: (payload: Record<string, unknown>) => api.create('phil_tasks', payload),

    updatePhilTask: (id: string, payload: Record<string, unknown>) =>
      api.update('phil_tasks', id, payload),

    ensurePhilTask: async ({
      nonprofitId,
      assistantKey,
      profileId,
      conversationId,
      capabilityKey,
      goal,
      title,
    }: {
      nonprofitId: string;
      assistantKey: string;
      profileId?: string | null;
      conversationId?: string | null;
      capabilityKey?: string | null;
      goal?: string | null;
      title?: string | null;
    }) => {
      let existingQuery = api.supabase
        .from('phil_tasks')
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .eq('assistant_key', assistantKey)
        .order('updated_at', { ascending: false })
        .limit(1);

      if (conversationId) {
        existingQuery = existingQuery.eq('conversation_id', conversationId);
      } else if (profileId) {
        existingQuery = existingQuery.eq('profile_id', profileId);
      }

      const existing = await existingQuery.maybeSingle();

      if (!existing.error && existing.data) {
        const updated = await get().updatePhilTask(existing.data.id, {
          capability_key: capabilityKey || existing.data.capability_key || null,
          goal: goal || existing.data.goal || null,
          latest_summary: goal || existing.data.latest_summary || null,
          title: title || existing.data.title || 'Active task',
          status:
            existing.data.status === 'completed' || existing.data.status === 'cancelled'
              ? 'active'
              : existing.data.status,
        });
        return updated;
      }

      const created = await get().createPhilTask({
        nonprofit_id: nonprofitId,
        conversation_id: conversationId || null,
        profile_id: profileId || null,
        assistant_key: assistantKey,
        capability_key: capabilityKey || null,
        title: title || 'Active task',
        goal: goal || null,
        latest_summary: goal || null,
        status: 'active',
      });

      if (created.data?.id && conversationId) {
        await api.supabase
          .from('phil_conversations')
          .update({ current_task_id: created.data.id })
          .eq('id', conversationId);
      }

      return created;
    },

    listContextAssets: async (
      nonprofitId: string,
      filters: { assistantKeys?: string[]; assistantKey?: string } & Record<string, unknown> = {},
    ) => {
      let query = api.supabase
        .from('phil_context_assets')
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false });

      if (filters.assistantKeys?.length) query = query.in('assistant_key', filters.assistantKeys);
      if (filters.assistantKey) query = query.eq('assistant_key', filters.assistantKey);
      if (filters.taskId) query = query.eq('task_id', filters.taskId);
      if (filters.status) query = query.eq('status', filters.status);

      const { data, error } = await query;
      return { data: data || [], error };
    },

    createContextAsset: (payload: Record<string, unknown>) =>
      api.create('phil_context_assets', payload),

    updateContextAsset: (id: string, payload: Record<string, unknown>) =>
      api.update('phil_context_assets', id, payload),

    /**
     * Find similar nonprofits for community matching.
     * Uses dual-embedding scoring + geographic proximity.
     * Returns match reasons (e.g., "similar mission", "same region").
     */
    findSimilarNonprofits: (nonprofitId: string, options: Record<string, unknown> = {}) =>
      api.rpc('find_similar_nonprofits', {
        target_nonprofit_id: nonprofitId,
        similarity_threshold: options.threshold || 0.6,
        limit_count: options.limit || 15,
        exclude_existing_relationships: options.excludeExisting !== false,
      }),
  };
}
