/**
 * useCampaigns Hook (TanStack Query)
 *
 * Fetches and manages campaign data connected to live donations and grant applications.
 * NO MOCK DATA - returns real data or empty state.
 *
 * Features:
 * - Parallel fetching of campaigns, donations, and grant applications
 * - Optimistic CRUD mutations
 * - Automatic cache invalidation
 * - Free tier campaign limit enforcement
 */
import { useMemo } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useCascadeMutation } from '@hooks/useCascadeMutation';
import { campaignsApi } from '@api/index';
import { queryKeys } from '@lib/queryKeys';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Campaign {
  id: string | number;
  name: string;
  description?: string;
  goal?: number;
  raised?: number;
  donor_count?: number;
  status?: string;
  campaign_type?: string;
  start_date?: string;
  end_date?: string | null;
  nonprofit_id: string;
  program_id?: string | null;
  program_name?: string; // joined from programs table
  isGenerated?: boolean;
}

export interface Donation {
  id: string | number;
  amount: string | number;
  campaign?: string;
  category?: string;
  donor_id?: string;
  donor_email?: string;
  status: string;
}

export interface GrantApp {
  id: string | number;
  status: string;
  amount_requested?: number | string;
  campaign_id?: string | number;
  created_at: string;
}

// ── Fetch Functions ──────────────────────────────────────────────────────────

const fetchCampaignRows = async (nonprofitId: string | undefined | null) => {
  const { data, error } = await campaignsApi.listOrdered(nonprofitId);
  if (error) throw new Error(error);
  return (data || []).map((campaign: any) => {
    const program = Array.isArray(campaign.program) ? campaign.program[0] : campaign.program;

    return {
      ...campaign,
      program_name: program?.name || campaign.program_name || undefined,
    };
  });
};

const fetchDonations = async (nonprofitId: string | undefined | null) => {
  const { data, error } = await campaignsApi.fetchDonations(nonprofitId);
  if (error) throw new Error(error);
  return data || [];
};

const fetchGrantApplications = async (nonprofitId: string | undefined | null) => {
  const { data, error } = await campaignsApi.fetchGrantApplications(nonprofitId);
  if (error) throw new Error(error);
  return data || [];
};

// ── Computation ──────────────────────────────────────────────────────────────

const buildCampaigns = (
  campaignRows: Campaign[],
  donations: Donation[],
  grantApplications: GrantApp[],
) => {
  // Build donation breakdown
  const dSet = new Set<string>();
  donations.forEach((d) => {
    if (d.donor_id) dSet.add(d.donor_id);
    else if (d.donor_email) dSet.add(d.donor_email);
    else dSet.add(d.id.toString());
  });
  const totalDonors = dSet.size;
  const totalRaised = donations.reduce((sum, d) => sum + (parseFloat(d.amount as string) || 0), 0);

  const campaignBreakdown: Record<string, any> = {};
  donations.forEach((donation) => {
    const campaignName = donation.campaign || donation.category || 'General Fund';
    if (!campaignBreakdown[campaignName]) {
      campaignBreakdown[campaignName] = {
        name: campaignName,
        raised: 0,
        donorCount: 0,
        donorSet: new Set<string>(),
        donations: [] as Donation[],
      };
    }
    campaignBreakdown[campaignName].raised += parseFloat(donation.amount as string) || 0;
    if (donation.donor_id) campaignBreakdown[campaignName].donorSet.add(donation.donor_id);
    campaignBreakdown[campaignName].donations.push(donation);
  });

  Object.values(campaignBreakdown).forEach((c: any) => {
    c.donorCount = c.donorSet.size;
    delete c.donorSet;
  });

  // Build final campaigns list
  let finalCampaigns: any[] = [];
  if (campaignRows.length > 0) {
    finalCampaigns = campaignRows.map((campaign) => {
      const derivedData = campaignBreakdown[campaign.name] || {};
      let daysLeft = null;
      if (campaign.end_date) {
        const endDate = new Date(campaign.end_date);
        const diffTime = endDate.getTime() - new Date().getTime();
        daysLeft = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
      }
      const linkedGrants = grantApplications.filter((g) => g.campaign_id === campaign.id);
      return {
        ...campaign,
        raised: Math.max(derivedData.raised || 0, campaign.raised || 0),
        donorCount: Math.max(derivedData.donorCount || 0, campaign.donor_count || 0),
        grantCount: linkedGrants.length,
        daysLeft,
        endDate: campaign.end_date,
      };
    });
  } else if (Object.keys(campaignBreakdown).length > 0) {
    finalCampaigns = Object.values(campaignBreakdown).map((derived, idx) => ({
      id: `derived-${idx}`,
      name: derived.name,
      description: `Auto-generated from ${derived.donations.length} donation(s)`,
      goal: (derived.raised || 0) * 1.5,
      raised: derived.raised,
      status: 'active',
      donorCount: derived.donorCount,
      grantCount: 0,
      daysLeft: null,
      endDate: null,
      isGenerated: true,
    }));
  }

  // Metrics
  const activeGrantApps = grantApplications.filter((g) =>
    ['discovered', 'saved', 'in_progress', 'submitted'].includes(g.status),
  );
  const grantsWritten = grantApplications.filter((g) =>
    ['submitted', 'awarded'].includes(g.status),
  ).length;
  const activeCampaignsCount = finalCampaigns.filter((c) => c.status === 'active').length;
  const completedCampaigns = finalCampaigns.filter((c) => c.status === 'completed').length;

  return {
    campaigns: finalCampaigns,
    metrics: {
      totalRaised,
      totalDonors,
      activeCampaigns: activeCampaignsCount,
      activeGrantApplications: activeGrantApps.length,
      grantsWritten,
      completedCampaigns,
    },
  };
};

// ── Hook ─────────────────────────────────────────────────────────────────────

export const useCampaigns = (nonprofitId: string | undefined | null, planType = 'free') => {
  const queryClient = useQueryClient();
  const campaignsKey = queryKeys.campaigns.list(nonprofitId);

  // Parallel queries — all three fire simultaneously
  const results = useQueries({
    queries: [
      {
        queryKey: campaignsKey,
        queryFn: () => fetchCampaignRows(nonprofitId),
        enabled: !!nonprofitId,
        staleTime: 5 * 60 * 1000,
      },
      {
        queryKey: queryKeys.dashboard.donations(nonprofitId),
        queryFn: () => fetchDonations(nonprofitId),
        enabled: !!nonprofitId,
        staleTime: 5 * 60 * 1000,
      },
      {
        queryKey: queryKeys.grants.applications(nonprofitId),
        queryFn: () => fetchGrantApplications(nonprofitId),
        enabled: !!nonprofitId,
        staleTime: 5 * 60 * 1000,
      },
    ],
  });

  const [campaignsRes, donationsRes, grantsRes] = results;
  const loading = results.some((r) => r.isLoading);
  const queryError = results.find((r) => r.error)?.error;

  // Compute campaigns + metrics from the three data sources
  const { campaigns, metrics } = useMemo(() => {
    if (loading)
      return {
        campaigns: [] as any[],
        metrics: {
          totalRaised: 0,
          totalDonors: 0,
          activeCampaigns: 0,
          activeGrantApplications: 0,
          grantsWritten: 0,
          completedCampaigns: 0,
        },
      };
    return buildCampaigns(
      (campaignsRes?.data as Campaign[]) || [],
      (donationsRes?.data as Donation[]) || [],
      (grantsRes?.data as GrantApp[]) || [],
    );
  }, [campaignsRes?.data, donationsRes?.data, grantsRes?.data, loading]);

  // ── Mutations ─────────────────────────────────────────────────────────────

  // 1. Create Campaign
  const createMutation = useCascadeMutation({
    domain: 'campaigns',
    nonprofitId,
    primaryKeys: [campaignsKey],
    mutationFn: async (payload: any) => {
      if (!nonprofitId) throw new Error('No nonprofit ID provided');

      // Front-end limit check
      const activeCount = campaigns.filter((c) => c.status === 'active').length;
      if (planType === 'free' && activeCount >= 2) {
        throw new Error('LIMIT_REACHED');
      }

      const fullPayload = {
        ...payload,
        nonprofit_id: nonprofitId,
        status: !payload.status || payload.status === 'planning' ? 'draft' : payload.status,
        raised: 0,
        donor_count: 0,
      };

      const { data, error } = await campaignsApi.create(fullPayload);
      if (error) throw new Error(error);
      return data;
    },
    onMutate: async (newCampaign) => {
      await queryClient.cancelQueries({ queryKey: campaignsKey });
      const previous = queryClient.getQueryData(campaignsKey);
      queryClient.setQueryData(campaignsKey, (old: any[] = []) => [
        {
          id: `temp-${Date.now()}`,
          nonprofit_id: nonprofitId,
          status: 'draft',
          raised: 0,
          donor_count: 0,
          created_at: new Date().toISOString(),
          ...newCampaign,
        },
        ...old,
      ]);
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(campaignsKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: campaignsKey });
    },
  });

  // 2. Update Campaign
  const updateMutation = useCascadeMutation({
    domain: 'campaigns',
    nonprofitId,
    primaryKeys: [campaignsKey],
    mutationFn: async ({ campaignId, updates }: { campaignId: any; updates: any }) => {
      const { data, error } = await campaignsApi.update(campaignId, updates);
      if (error) throw new Error(error);
      return data;
    },
    onMutate: async ({ campaignId, updates }) => {
      await queryClient.cancelQueries({ queryKey: campaignsKey });
      const previous = queryClient.getQueryData(campaignsKey);
      queryClient.setQueryData(campaignsKey, (old: any[] = []) =>
        old.map((c) => (c.id === campaignId ? { ...c, ...updates } : c)),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(campaignsKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: campaignsKey });
    },
  });

  // 3. Delete Campaign
  const deleteMutation = useCascadeMutation({
    domain: 'campaigns',
    nonprofitId,
    primaryKeys: [campaignsKey],
    mutationFn: async (campaignId: string | number) => {
      const { error } = await campaignsApi.delete(campaignId);
      if (error) throw new Error(error);
    },
    onMutate: async (campaignId) => {
      await queryClient.cancelQueries({ queryKey: campaignsKey });
      const previous = queryClient.getQueryData(campaignsKey);
      queryClient.setQueryData(campaignsKey, (old: any[] = []) =>
        old.filter((c) => c.id !== campaignId),
      );
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(campaignsKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: campaignsKey });
    },
  });

  // ── Wrapped functions ────────────────────────────────────────────────────
  const createCampaign = async (
    campaignData: any,
  ): Promise<{
    data?: any;
    error?: string;
    message?: string;
    success?: boolean;
    permission?: boolean;
  }> => {
    try {
      const data = await createMutation.mutateAsync(campaignData);
      return { data, success: true };
    } catch (err: any) {
      if (err.message === 'LIMIT_REACHED') {
        return {
          error: 'LIMIT_REACHED',
          message: 'Free tier is limited to 2 active campaigns.',
        };
      }
      return { error: err.message };
    }
  };

  const updateCampaign = async (
    campaignId: any,
    updates: any,
  ): Promise<{ data?: any; error?: string; success?: boolean; permission?: boolean }> => {
    try {
      const data = await updateMutation.mutateAsync({ campaignId, updates });
      return { data, success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  };

  const deleteCampaign = async (
    campaignId: any,
  ): Promise<{ error?: string; success?: boolean; permission?: boolean }> => {
    try {
      await deleteMutation.mutateAsync(campaignId);
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  };

  const refetch = () => results.forEach((r) => r.refetch());

  return {
    campaigns,
    metrics,
    loading,
    error: (queryError as Error)?.message || null,
    hasData: campaigns.length > 0,
    isEmpty: campaigns.length === 0 && !loading,
    refetch,
    createCampaign,
    updateCampaign,
    deleteCampaign,
  };
};

export default useCampaigns;
