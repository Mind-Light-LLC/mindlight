import api from '@api/client';

export const DASHBOARD_ENTITY_CREATED_EVENT = 'mindlight-dashboard-entity-created';

export type DashboardEntityType = 'campaign' | 'event' | 'program' | 'opportunity';

export async function getCurrentUserId() {
  try {
    const auth = api.supabase?.auth;
    if (typeof auth?.getSession === 'function') {
      const { data, error } = await auth.getSession();
      if (error) return null;
      return data?.session?.user?.id || null;
    }
    if (typeof auth?.getUser === 'function') {
      const { data, error } = await auth.getUser();
      if (error) return null;
      return data?.user?.id || null;
    }
    return null;
  } catch {
    return null;
  }
}

export async function withCurrentUserAsCreator<T extends object>(payload: T) {
  if ('created_by' in payload && payload.created_by) return payload;

  const userId = await getCurrentUserId();
  if (!userId) return payload;

  return {
    ...payload,
    created_by: userId,
  };
}

export function broadcastDashboardEntityCreated({
  entityType,
  nonprofitId,
  record,
}: {
  entityType: DashboardEntityType;
  nonprofitId?: string | null;
  record?: { id?: string | number | null; nonprofit_id?: string | null } | null;
}) {
  if (typeof window === 'undefined') return;

  window.dispatchEvent(
    new CustomEvent(DASHBOARD_ENTITY_CREATED_EVENT, {
      detail: {
        entityType,
        nonprofitId: nonprofitId || record?.nonprofit_id || null,
        recordId: record?.id || null,
      },
    }),
  );

  // Campaign rollups are persisted onto the nonprofits table for map markers.
  if (entityType === 'campaign') {
    window.dispatchEvent(new CustomEvent('invalidate-nonprofits'));
  }
}
