import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@lib/queryKeys';
import { awardedAmountOf, type AwardedAmountSource } from '@lib/grantAwardedAmount';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * useOrgSnapshot — Organizational Context for Phil AI
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Builds a compressed JSON payload representing the nonprofit's entire
 * operational state. This is sent with every Phil AI request so Phil
 * has deterministic, real-time context.
 *
 * The snapshot is READ-ONLY and assembled from existing TanStack Query
 * caches. It does NOT trigger any additional network calls — it just
 * reads what's already loaded.
 *
 * Data sources (all from TanStack Query cache):
 *   - grants cache → pipeline count, total awarded, hit rate
 *   - donations cache → YTD total, donor count, recurring %
 *   - campaigns cache → active campaigns, total raised vs goal
 *   - funds cache → cash position by restriction type
 *   - goals cache → progress toward goals
 *   - programs cache → active programs, beneficiary count
 *   - team cache → team size, role distribution
 *   - events cache → upcoming events, ticket revenue
 *
 * Usage:
 *   const { snapshot, isReady } = useOrgSnapshot(nonprofitId);
 *   // Pass snapshot to Phil: { context: snapshot }
 */

// ─── Types ───────────────────────────────────────────────────────────

export interface OrgSnapshot {
  /** ISO timestamp when this snapshot was assembled. */
  generatedAt: string;
  /** The nonprofit this snapshot belongs to. */
  nonprofitId: string;
  /** Financial summary. */
  financials: {
    totalDonationsYTD: number;
    donorCount: number;
    recurringDonorCount: number;
    totalGrantsAwarded: number;
    grantsPipelineCount: number;
    grantSuccessRate: number;
    totalCashPosition: number;
    fundBreakdown: {
      unrestricted: number;
      temporarily: number;
      permanently: number;
    };
  };
  /** Campaigns summary. */
  campaigns: {
    activeCount: number;
    totalGoal: number;
    totalRaised: number;
    percentToGoal: number;
  };
  /** Programs summary. */
  programs: {
    activeCount: number;
    totalBudget: number;
    totalBeneficiaries: number;
  };
  /** Team summary. */
  team: {
    totalMembers: number;
    roles: Record<string, number>;
  };
  /** Events summary. */
  events: {
    upcomingCount: number;
    totalRevenue: number;
  };
  /** Goals summary. */
  goals: {
    totalGoals: number;
    onTrackCount: number;
    atRiskCount: number;
    averageProgress: number;
  };
}

// ─── Cache Readers ───────────────────────────────────────────────────

function readCacheArray<T>(
  queryClient: ReturnType<typeof useQueryClient>,
  key: readonly unknown[],
): T[] {
  return (queryClient.getQueryData(key) as T[] | undefined) ?? [];
}

// ─── Hook ────────────────────────────────────────────────────────────

export function useOrgSnapshot(nonprofitId: string | undefined) {
  const queryClient = useQueryClient();

  /**
   * This query doesn't fetch from the network. It assembles the snapshot
   * from existing TanStack Query caches. The `queryFn` reads from the
   * queryClient directly.
   *
   * It re-runs whenever any of the source caches are invalidated,
   * because we set a short staleTime and the cascade map handles
   * invalidation.
   */
  const { data: snapshot, isLoading } = useQuery({
    queryKey: queryKeys.snapshot.org(nonprofitId),
    queryFn: (): OrgSnapshot => {
      if (!nonprofitId) {
        throw new Error('nonprofitId required');
      }

      // Read from existing caches (zero network calls)
      const donations = readCacheArray<any>(queryClient, queryKeys.donations.list(nonprofitId));
      const grants = readCacheArray<any>(queryClient, queryKeys.grants.list(nonprofitId));
      const campaigns = readCacheArray<any>(queryClient, queryKeys.campaigns.list(nonprofitId));
      const funds = readCacheArray<any>(queryClient, queryKeys.funds.list(nonprofitId));
      const goals = readCacheArray<any>(queryClient, queryKeys.goals.list(nonprofitId));
      const programs = readCacheArray<any>(queryClient, queryKeys.programs.list(nonprofitId));
      const team = readCacheArray<any>(queryClient, queryKeys.team.list(nonprofitId));
      const events = readCacheArray<any>(queryClient, queryKeys.events.list(nonprofitId));

      // Financials
      const now = new Date();
      const startOfYear = new Date(now.getFullYear(), 0, 1);
      const completedDonations = donations.filter((d: any) => d.status === 'completed');
      const ytdDonations = completedDonations.filter(
        (d: any) => new Date(d.created_at) >= startOfYear,
      );
      const totalDonationsYTD = ytdDonations.reduce(
        (sum: number, d: any) => sum + (parseFloat(d.amount) || 0),
        0,
      );
      const donorSet = new Set(completedDonations.map((d: any) => d.donor_id || d.donor_email));
      const recurringDonors = completedDonations.filter((d: any) => d.is_recurring);

      // Grants. `nonprofit_grants` rows carry no `amount_awarded`; see awardedAmountOf.
      const awardedGrants = grants.filter((g: any) => g.status === 'awarded');
      const totalGrantsAwarded = awardedGrants.reduce(
        (sum: number, g: AwardedAmountSource) => sum + awardedAmountOf(g),
        0,
      );
      const decidedGrants = grants.filter((g: any) =>
        ['awarded', 'rejected', 'declined'].includes(g.status),
      );
      const grantSuccessRate =
        decidedGrants.length > 0 ? awardedGrants.length / decidedGrants.length : 0;
      const pipelineGrants = grants.filter((g: any) =>
        ['discovered', 'saved', 'in_progress', 'submitted'].includes(g.status),
      );

      // Funds
      const fundBreakdown = { unrestricted: 0, temporarily: 0, permanently: 0 };
      funds.forEach((f: any) => {
        const balance = parseFloat(f.balance) || 0;
        if (f.type === 'unrestricted') fundBreakdown.unrestricted += balance;
        else if (f.type === 'temporarily') fundBreakdown.temporarily += balance;
        else if (f.type === 'permanently') fundBreakdown.permanently += balance;
      });

      // Campaigns
      const activeCampaigns = campaigns.filter((c: any) => c.status === 'active');
      const totalGoal = activeCampaigns.reduce(
        (sum: number, c: any) => sum + (parseFloat(c.goal) || 0),
        0,
      );
      const totalRaised = activeCampaigns.reduce(
        (sum: number, c: any) => sum + (parseFloat(c.raised) || 0),
        0,
      );

      // Programs
      const activePrograms = programs.filter((p: any) => p.status === 'active');
      const totalBudget = activePrograms.reduce(
        (sum: number, p: any) => sum + (parseFloat(p.budget) || 0),
        0,
      );
      const totalBeneficiaries = activePrograms.reduce(
        (sum: number, p: any) => sum + (p.beneficiaries_served || 0),
        0,
      );

      // Team
      const roles: Record<string, number> = {};
      team.forEach((t: any) => {
        roles[t.role || 'staff'] = (roles[t.role || 'staff'] || 0) + 1;
      });

      // Events
      const upcomingEvents = events.filter((e: any) => new Date(e.event_date) >= now);
      const totalEventRevenue = events.reduce(
        (sum: number, e: any) => sum + (parseFloat(e.actual_revenue) || 0),
        0,
      );

      // Goals
      const activeGoals = goals.filter((g: any) => g.status !== 'archived');
      const goalProgresses = activeGoals.map((g: any) => {
        const target = parseFloat(g.target_amount) || 1;
        const current = parseFloat(g.current_amount) || 0;
        return current / target;
      });
      const averageProgress =
        goalProgresses.length > 0
          ? goalProgresses.reduce((a: number, b: number) => a + b, 0) / goalProgresses.length
          : 0;
      const onTrack = goalProgresses.filter((p: number) => p >= 0.5).length;
      const atRisk = goalProgresses.filter((p: number) => p < 0.25).length;

      return {
        generatedAt: now.toISOString(),
        nonprofitId,
        financials: {
          totalDonationsYTD,
          donorCount: donorSet.size,
          recurringDonorCount: new Set(recurringDonors.map((d: any) => d.donor_id || d.donor_email))
            .size,
          totalGrantsAwarded,
          grantsPipelineCount: pipelineGrants.length,
          grantSuccessRate: Math.round(grantSuccessRate * 100),
          totalCashPosition:
            fundBreakdown.unrestricted + fundBreakdown.temporarily + fundBreakdown.permanently,
          fundBreakdown,
        },
        campaigns: {
          activeCount: activeCampaigns.length,
          totalGoal,
          totalRaised,
          percentToGoal: totalGoal > 0 ? Math.round((totalRaised / totalGoal) * 100) : 0,
        },
        programs: {
          activeCount: activePrograms.length,
          totalBudget,
          totalBeneficiaries,
        },
        team: {
          totalMembers: team.length,
          roles,
        },
        events: {
          upcomingCount: upcomingEvents.length,
          totalRevenue: totalEventRevenue,
        },
        goals: {
          totalGoals: activeGoals.length,
          onTrackCount: onTrack,
          atRiskCount: atRisk,
          averageProgress: Math.round(averageProgress * 100),
        },
      };
    },
    enabled: !!nonprofitId,
    staleTime: 30 * 1000, // 30 seconds — refreshes often since it reads from cache
    gcTime: 5 * 60 * 1000,
  });

  return {
    snapshot: snapshot ?? null,
    isReady: !!snapshot && !isLoading,
  };
}
