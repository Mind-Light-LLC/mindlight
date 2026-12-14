import { useEffect, useState } from 'react';
import { api } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';

/** The slice of an event this decision reads. */
export interface ManageableEvent {
  nonprofit_id?: string | null;
}

/**
 * Whether the signed-in viewer may manage (host check-in) this event.
 *
 * True when the viewer's profile is linked to the event's org, or when the
 * viewer holds an ACTIVE `nonprofit_admins` row for that org (admins are
 * ownership; see the two-membership-tables rule). The decision reads the
 * viewer's own membership rather than `nonprofits.owner_id`, because event
 * reads embed `nonprofits_public`, which carries no `owner_id` column.
 *
 * This only decides whether the control is shown. The check-in surface and
 * its writes are still gated by RLS on the server.
 */
export function useCanManageEvent(event: ManageableEvent | null | undefined): boolean {
  const { user } = useAuth();
  const { profile } = useProfile();
  const userId: string | undefined = user?.id;
  const eventOrgId = event?.nonprofit_id ?? null;
  const rawProfileOrgId: unknown = profile?.nonprofit_id;
  const profileOrgId = typeof rawProfileOrgId === 'string' ? rawProfileOrgId : null;
  const linkedByProfile = Boolean(userId && eventOrgId && profileOrgId === eventOrgId);

  const [isActiveAdmin, setIsActiveAdmin] = useState(false);

  useEffect(() => {
    setIsActiveAdmin(false);
    if (!userId || !eventOrgId || linkedByProfile) return undefined;

    let cancelled = false;
    const check = async () => {
      const { data, error } = await api.list(
        'nonprofit_admins',
        { user_id: userId, nonprofit_id: eventOrgId, status: 'active' },
        { select: 'id', limit: 1 },
      );
      if (cancelled) return;
      setIsActiveAdmin(!error && Array.isArray(data) && data.length > 0);
    };
    void check();

    return () => {
      cancelled = true;
    };
  }, [userId, eventOrgId, linkedByProfile]);

  return linkedByProfile || isActiveAdmin;
}
