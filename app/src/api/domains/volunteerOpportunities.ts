import api from '@api/client';
import { broadcastDashboardEntityCreated, withCurrentUserAsCreator } from './entityCreation';
import type { Database } from '@/types/supabase';

export type VolunteerOpportunityInsert =
  Database['public']['Tables']['volunteer_opportunities']['Insert'];

export type VolunteerOpportunityUpdate =
  Database['public']['Tables']['volunteer_opportunities']['Update'];

const ACTIVE_VOLUNTEER_COUNT_LIMIT = 500;

export const volunteerOpportunitiesApi = {
  list: (nonprofitId: string) =>
    api.list('volunteer_opportunities', { nonprofit_id: nonprofitId }, { orderBy: 'created_at' }),

  create: async (data: VolunteerOpportunityInsert) => {
    const payload = await withCurrentUserAsCreator(data);
    const result = await api.create('volunteer_opportunities', payload);

    if (result?.data) {
      broadcastDashboardEntityCreated({
        entityType: 'opportunity',
        nonprofitId: result.data.nonprofit_id || payload.nonprofit_id,
        record: result.data,
      });
    }

    return result;
  },

  update: async (id: string, data: VolunteerOpportunityUpdate) =>
    api.update('volunteer_opportunities', id, data),

  countActiveVolunteers: async (
    nonprofitId: string,
  ): Promise<{ count: number; error: Error | null }> => {
    const result = await api.list(
      'volunteer_people',
      { nonprofit_id: nonprofitId, status: 'active' },
      { select: 'id', limit: ACTIVE_VOLUNTEER_COUNT_LIMIT },
    );
    if (result.error) {
      const err =
        result.error instanceof Error
          ? result.error
          : new Error(String((result.error as { message?: unknown })?.message ?? result.error));
      return { count: 0, error: err };
    }
    const rows = Array.isArray(result.data) ? result.data : [];
    return { count: rows.length, error: null };
  },
};
