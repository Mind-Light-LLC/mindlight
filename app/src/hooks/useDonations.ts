// useDonations Hook (TanStack Query Edition)
// Uses the unified donations query key so ALL tabs share one cache.
// NO MOCK DATA - returns real data or empty state

import { useQuery } from '@tanstack/react-query';
import { financialsApi } from '@api';
import { calculateDonationStats } from '@lib/financial';
import { queryKeys } from '@lib/queryKeys';

export const useDonations = (nonprofitId: string | undefined | null) => {
  const donationsKey = queryKeys.donations.list(nonprofitId);

  const {
    data: rawDonations,
    isLoading: loading,
    status,
    error,
    refetch,
  } = useQuery({
    queryKey: donationsKey,
    queryFn: async () => {
      const { data, error } = await financialsApi.listAllDonations(nonprofitId);
      if (error) throw error;
      return data || [];
    },
    enabled: !!nonprofitId,
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const donations = rawDonations || [];
  const hasData = donations.length > 0;
  const stats = calculateDonationStats(donations);

  return {
    donations,
    stats,
    loading,
    status,
    error: error?.message || null,
    hasData,
    isEmpty: !hasData && !loading,
    refetch,
  };
};
