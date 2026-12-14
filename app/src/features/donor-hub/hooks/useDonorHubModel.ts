import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { eventsApi, financialsApi } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { useSavedNonprofits } from '@hooks/useSavedNonprofits';
import { mergeLocalFavoritesToProfile } from '@lib/auth/mergeLocalFavorites';
import { completedTotal } from '../lib/giving';
import type {
  DonorDonationRow,
  DonorHubModel,
  DonorRsvpRow,
  DonorVolunteerLog,
  SavedOrgRow,
} from '../types';

const RSVP_SELECT = `
  event_id,
  status,
  nonprofit_events (
    id,
    title,
    event_date,
    location,
    nonprofits:nonprofits_public!nonprofit_id (
      name,
      logo_url
    )
  )
`;

/** Minimal chain shape for the @api query-builder callbacks (no `any`). */
interface DonorHubQueryChain {
  select: (columns: string) => DonorHubQueryChain;
  eq: (column: string, value: string) => DonorHubQueryChain;
  order: (column: string, options: { ascending: boolean }) => DonorHubQueryChain;
}

/**
 * Donor hub model: donations, saved orgs (profile store), volunteering.
 *
 * Favorites migration: a once-per-mount, ref-guarded
 * `mergeLocalFavoritesToProfile` call runs for the signed-in user so
 * localStorage favorites migrate on ANY hub entry point, not just the map
 * button. The merge dispatches `favoritesUpdated` on success, which this
 * model listens for and refetches the saved query, so the saved read always
 * converges on the merged state (replay-safe: the merge no-ops on empty
 * storage and absorbs UNIQUE-constraint rejections).
 */
export function useDonorHubModel(): DonorHubModel {
  const { user } = useAuth() as { user: User | null };

  const [donations, setDonations] = useState<DonorDonationRow[]>([]);
  const [donationsLoading, setDonationsLoading] = useState(false);
  const [volunteerLogs, setVolunteerLogs] = useState<DonorVolunteerLog[]>([]);
  const [rsvps, setRsvps] = useState<DonorRsvpRow[]>([]);

  const saved = useSavedNonprofits(user?.id);
  const savedRefetch = saved.refetch;

  // Once-per-mount favorites migration for the signed-in user.
  const mergedForUserRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.id) return;
    if (mergedForUserRef.current === user.id) return;
    mergedForUserRef.current = user.id;
    void mergeLocalFavoritesToProfile(user.id);
  }, [user?.id]);

  // Same-session favorite toggles (map button, merge) refresh the saved list.
  useEffect(() => {
    const onFavoritesUpdated = () => {
      void savedRefetch();
    };
    window.addEventListener('favoritesUpdated', onFavoritesUpdated);
    return () => window.removeEventListener('favoritesUpdated', onFavoritesUpdated);
  }, [savedRefetch]);

  useEffect(() => {
    if (!user?.id) {
      setDonations([]);
      setVolunteerLogs([]);
      setRsvps([]);
      return undefined;
    }
    const userId = user.id;
    let cancelled = false;

    const fetchDonations = async () => {
      setDonationsLoading(true);
      const { data, error } = await financialsApi.listDonorDonations(userId);
      if (!cancelled) {
        if (!error && data) setDonations(data as DonorDonationRow[]);
        setDonationsLoading(false);
      }
    };

    const fetchVolunteerLogs = async () => {
      const { data, error } = await financialsApi.queryVolunteerLogs((q: DonorHubQueryChain) =>
        q
          .select('*, nonprofits:nonprofits_public(name, logo_url)')
          .eq('profile_id', userId)
          .order('created_at', { ascending: false }),
      );
      if (!cancelled && !error && data) setVolunteerLogs(data as DonorVolunteerLog[]);
    };

    const fetchRsvps = async () => {
      const { data, error } = await eventsApi.queryRsvps((q: DonorHubQueryChain) =>
        q.select(RSVP_SELECT).eq('profile_id', userId),
      );
      if (!cancelled && !error && data) setRsvps(data as DonorRsvpRow[]);
    };

    void fetchDonations();
    void fetchVolunteerLogs();
    void fetchRsvps();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const totalHours = volunteerLogs.reduce<number>((sum, log) => {
    const parsed = Number(log.hours);
    return sum + (Number.isFinite(parsed) ? parsed : 0);
  }, 0);

  const now = new Date();
  const upcomingEvents = rsvps.filter(
    (rsvp) => rsvp.nonprofit_events && new Date(rsvp.nonprofit_events.event_date) >= now,
  );

  return {
    user,
    donations,
    donationsLoading,
    completedTotal: completedTotal(donations),
    savedOrgs: (saved.savedRows ?? []) as SavedOrgRow[],
    savedLoading: saved.isLoading,
    volunteerLogs,
    upcomingEvents,
    totalHours,
  };
}
