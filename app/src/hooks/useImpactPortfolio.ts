/**
 * useImpactPortfolio — Fetches all data for a user's complete impact portfolio
 *
 * This is the primary hook for the Impact Portfolio feature.
 * It aggregates: impact score, donations, pipeline tracking, badges,
 * saved nonprofits, events, and shares into a single unified state.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { impactApi } from '@api';

export const useImpactPortfolio = (profileId) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasData, setHasData] = useState(false);

  // Individual data slices
  const [impactScore, setImpactScore] = useState(null);
  const [donations, setDonations] = useState([]);
  const [pipeline, setPipeline] = useState([]);
  const [badges, setBadges] = useState([]);
  const [savedOrgs, setSavedOrgs] = useState([]);
  const [events, setEvents] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [shares, setShares] = useState([]);

  const fetchAll = useCallback(async () => {
    if (!profileId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Parallel fetch all portfolio data
      const [
        scoreRes,
        donationsRes,
        pipelineRes,
        badgesRes,
        savedRes,
        eventsRes,
        ticketsRes,
        sharesRes,
      ] = await Promise.allSettled([
        impactApi.getImpactScore(profileId),
        impactApi.getDonorDonations(profileId),
        impactApi.getDonorPipeline(profileId),
        impactApi.getDonorBadges(profileId),
        impactApi.getSavedNonprofits(profileId),
        impactApi.getDonorEvents(profileId),
        impactApi.getDonorTickets(profileId),
        impactApi.getDonorShares(profileId),
      ]);

      // Extract results safely
      if (scoreRes.status === 'fulfilled' && scoreRes.value?.data) {
        setImpactScore(scoreRes.value.data);
      }
      if (donationsRes.status === 'fulfilled' && donationsRes.value?.data) {
        setDonations(donationsRes.value.data);
      }
      if (pipelineRes.status === 'fulfilled' && pipelineRes.value?.data) {
        setPipeline(pipelineRes.value.data);
      }
      if (badgesRes.status === 'fulfilled' && badgesRes.value?.data) {
        setBadges(badgesRes.value.data);
      }
      if (savedRes.status === 'fulfilled' && savedRes.value?.data) {
        setSavedOrgs(savedRes.value.data);
      }
      if (eventsRes.status === 'fulfilled' && eventsRes.value?.data) {
        setEvents(eventsRes.value.data);
      }
      if (ticketsRes.status === 'fulfilled' && ticketsRes.value?.data) {
        setTickets(ticketsRes.value.data);
      }
      if (sharesRes.status === 'fulfilled' && sharesRes.value?.data) {
        setShares(sharesRes.value.data);
      }

      // Determine if we have any data at all
      const anyData = [
        donationsRes,
        pipelineRes,
        badgesRes,
        savedRes,
        eventsRes,
        ticketsRes,
        sharesRes,
      ].some((res) => res.status === 'fulfilled' && res.value?.data?.length > 0);
      setHasData(anyData);
    } catch (err) {
      console.error('Error fetching impact portfolio:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Computed stats
  const stats = useMemo(() => {
    const totalDonated = donations.reduce((sum, d) => sum + (parseFloat(d.amount) || 0), 0);
    const uniqueOrgs = new Set(donations.map((d) => d.nonprofit_id)).size;
    const totalEvents = events.length + tickets.length;
    const activePipelines = pipeline.filter(
      (p) => !['delivered', 'verified'].includes(p.status),
    ).length;
    const completedPipelines = pipeline.filter((p) =>
      ['delivered', 'verified'].includes(p.status),
    ).length;

    return {
      totalDonated,
      donationCount: donations.length,
      uniqueOrgs,
      totalEvents,
      badgeCount: badges.length,
      shareCount: shares.length,
      savedOrgCount: savedOrgs.length,
      activePipelines,
      completedPipelines,
      score: impactScore?.score || 0,
      isMonthlyGiver: impactScore?.is_monthly_giver || false,
    };
  }, [donations, events, tickets, badges, shares, savedOrgs, pipeline, impactScore]);

  // Unified activity timeline (most recent first)
  const timeline = useMemo(() => {
    const items = [];

    donations.forEach((d) => {
      items.push({
        type: 'donation',
        date: d.created_at,
        title: `Donated $${parseFloat(d.amount).toFixed(2)}`,
        subtitle: d.nonprofits?.name || 'Unknown Organization',
        icon: 'heart',
        data: d,
      });
    });

    events.forEach((e) => {
      items.push({
        type: 'event',
        date: e.created_at,
        title: `RSVP'd to ${e.nonprofit_events?.title || 'Event'}`,
        subtitle: e.nonprofit_events?.venue || '',
        icon: 'calendar',
        data: e,
      });
    });

    badges.forEach((b) => {
      items.push({
        type: 'badge',
        date: b.earned_at,
        title: `Earned: ${b.badge_label}`,
        subtitle: b.description,
        icon: 'award',
        data: b,
      });
    });

    shares.forEach((s) => {
      items.push({
        type: 'share',
        date: s.shared_at,
        title: `Shared ${s.share_type} on ${s.platform}`,
        subtitle: '',
        icon: 'share',
        data: s,
      });
    });

    // Sort by date descending
    items.sort((a, b) => Number(new Date(b.date)) - Number(new Date(a.date)));
    return items;
  }, [donations, events, badges, shares]);

  return {
    loading,
    error,
    hasData,
    isEmpty: !hasData && !loading,

    // Raw data
    impactScore,
    donations,
    pipeline,
    badges,
    savedOrgs,
    events,
    tickets,
    shares,

    // Computed
    stats,
    timeline,

    // Actions
    refetch: fetchAll,
  };
};
