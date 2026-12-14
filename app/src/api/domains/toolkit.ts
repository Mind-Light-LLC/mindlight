import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TOOLKIT DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Generic CRUD for toolkit tables: social outreach, media center,
 * strategy, board, outputs, volunteer logs.
 */

export const toolkitApi = {
  /**
   * Fetch records from any toolkit table for a nonprofit.
   */
  fetch: (table, nonprofitId) =>
    api.list(table, { nonprofit_id: nonprofitId }, { orderBy: 'created_at' }),

  /**
   * Save (create or update) a toolkit record.
   */
  save: (table, id, data) => (id ? api.update(table, id, data) : api.create(table, data)),

  /**
   * Remove a toolkit record.
   */
  remove: (table, id) => api.delete(table, id),

  /**
   * Fetch all toolkit data for a nonprofit in one batch.
   * Used by the dashboard to hydrate all toolkit modules.
   */
  fetchAll: async (nonprofitId: string) => {
    const tables = [
      { key: 'social', table: 'nonprofit_social_outreach' },
      { key: 'media', table: 'nonprofit_media_center' },
      { key: 'strategy', table: 'nonprofit_strategy' },
      { key: 'board', table: 'nonprofit_board' },
      { key: 'grants', table: 'nonprofit_grants' },
      { key: 'outputs', table: 'nonprofit_outputs' },
      { key: 'volunteers', table: 'volunteer_logs' },
    ];

    const results = await api.batch(
      tables.map(({ table }) =>
        api.supabase
          .from(table)
          .select(table === 'volunteer_logs' ? '*, profiles(full_name)' : '*')
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false }),
      ),
    );

    const toolkitData = {};
    tables.forEach(({ key }, i) => {
      toolkitData[key] = results[i].data || [];
    });

    return toolkitData;
  },
};
