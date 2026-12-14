import { useCallback, useEffect, useState } from 'react';
import api from '@api/client';
import type { PromoteCampaign, PromoteStats } from './types';

const WINDOW_DAYS = 30;
/** Promote lists recent campaigns, not the whole history. QH-01 requires a bound. */
const CAMPAIGN_LIST_CAP = 50;

const EMPTY_STATS: PromoteStats = {
  newVolunteers: 0,
  pageViews: 0,
  enquiries: 0,
  activeOpportunities: 0,
};

/**
 * The four numbers the Promote subtab shows, and the campaign list under them.
 *
 * Every number here is of the volunteer funnel and nothing else. What it
 * replaced was not: `pageViews` counted `analytics_events` named `page_view`,
 * `profile_view` OR `volunteer_page_view` for the whole organization, with no
 * time bound, and fell back to `nonprofits.profile_views` when that came back
 * empty. Conversion rate then divided 30 days of roster additions by that
 * all-time, all-surface number, so the funnel percentage a nonprofit read was
 * two unrelated quantities in a ratio.
 *
 * Now:
 * - `newVolunteers` — people added to the roster in the window, from either
 *   table that holds them. Labelled as roster growth, not as sign-ups, because
 *   an import lands here too.
 * - `pageViews` / `enquiries` — the two events `/volunteer/:orgRef` emits, and
 *   only those. Both are 0 until that page gets traffic, which is the honest
 *   reading of a page that has just gone live.
 * - `activeOpportunities` — what a visitor to that page can actually see, since
 *   the anon SELECT policy on `volunteer_opportunities` is scoped to active
 *   rows.
 */
export function usePromoteStats(nonprofitId: string | undefined) {
  const [stats, setStats] = useState<PromoteStats>(EMPTY_STATS);
  const [campaigns, setCampaigns] = useState<PromoteCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    if (!nonprofitId) {
      setStats(EMPTY_STATS);
      setCampaigns([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const since = new Date();
      since.setDate(since.getDate() - WINDOW_DAYS);
      const sinceISO = since.toISOString();

      const counted = <T>(rows: T & { count?: number | null }) => rows.count || 0;

      const [volunteersRes, peopleRes, viewsRes, enquiriesRes, opportunitiesRes, campaignsRes] =
        await api.batch([
          api.supabase
            .from('nonprofit_volunteers')
            .select('id', { count: 'exact', head: true })
            .eq('nonprofit_id', nonprofitId)
            .gte('created_at', sinceISO),

          api.supabase
            .from('volunteer_people')
            .select('id', { count: 'exact', head: true })
            .eq('nonprofit_id', nonprofitId)
            .gte('created_at', sinceISO),

          api.supabase
            .from('analytics_events')
            .select('id', { count: 'exact', head: true })
            .eq('nonprofit_id', nonprofitId)
            .eq('event_name', 'volunteer_page_view')
            .gte('created_at', sinceISO),

          api.supabase
            .from('analytics_events')
            .select('id', { count: 'exact', head: true })
            .eq('nonprofit_id', nonprofitId)
            .eq('event_name', 'volunteer_enquiry_started')
            .gte('created_at', sinceISO),

          api.supabase
            .from('volunteer_opportunities')
            .select('id', { count: 'exact', head: true })
            .eq('nonprofit_id', nonprofitId)
            .eq('status', 'active'),

          api.supabase
            .from('campaigns')
            .select('id, name, status, start_date, end_date, goal, raised, donor_count')
            .eq('nonprofit_id', nonprofitId)
            .order('start_date', { ascending: false })
            .limit(CAMPAIGN_LIST_CAP),
        ]);

      setStats({
        newVolunteers: counted(volunteersRes) + counted(peopleRes),
        pageViews: counted(viewsRes),
        enquiries: counted(enquiriesRes),
        activeOpportunities: counted(opportunitiesRes),
      });
      setCampaigns((campaignsRes.data || []) as PromoteCampaign[]);
    } catch (err) {
      console.error('[usePromoteStats] Error fetching recruitment activity:', err);
      setError('Recruitment activity could not be loaded. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, campaigns, loading, error, refresh: fetchStats };
}
