import { useQuery } from '@tanstack/react-query';
import { publicGivingApi } from '@/api';

export type PublicGivingBundle = {
  version: number;
  nonprofit: {
    id: string;
    name: string;
    logo_url?: string | null;
    theme_color?: string | null;
    tagline?: string | null;
  };
  campaign: Record<string, unknown>;
  entities: Array<{
    entity_type: string;
    entity_id: string;
    label: string;
    subtitle: string | null;
  }>;
  stripe_ready: boolean;
  layout_variant: string;
  embed_allowlist_domains?: string[];
};

export function usePublicGivingBundle(
  nonprofitId: string | undefined,
  campaignId: string | undefined,
  layout?: string | null,
) {
  return useQuery({
    queryKey: ['public-giving-context', nonprofitId, campaignId, layout ?? ''],
    enabled: Boolean(nonprofitId && campaignId),
    queryFn: async () => {
      const { data, error } = await publicGivingApi.fetchContext({
        nonprofitId: nonprofitId as string,
        campaignId: campaignId as string,
        ...(layout ? { layout } : {}),
      });
      if (error) throw error;
      return data as PublicGivingBundle;
    },
    staleTime: 30_000,
  });
}
