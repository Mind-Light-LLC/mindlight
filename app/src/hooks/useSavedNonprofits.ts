import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { impactApi } from '@api';

export function useSavedNonprofits(profileId: string | null | undefined) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['savedNonprofits', profileId],
    queryFn: async () => {
      if (!profileId) return [];
      const { data, error } = await impactApi.getSavedNonprofits(profileId);
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(profileId),
    staleTime: 60_000,
  });

  const savedIds = (query.data ?? [])
    .map((row: { nonprofit_id?: string }) => row.nonprofit_id)
    .filter((id): id is string => typeof id === 'string');

  const isSaved = useCallback((nonprofitId: string) => savedIds.includes(nonprofitId), [savedIds]);

  const toggleSaved = useCallback(
    async (nonprofitId: string) => {
      if (!profileId) return { needsAuth: true as const };
      if (isSaved(nonprofitId)) {
        await impactApi.unsaveNonprofit(profileId, nonprofitId);
      } else {
        await impactApi.saveNonprofit(profileId, nonprofitId);
      }
      await queryClient.invalidateQueries({ queryKey: ['savedNonprofits', profileId] });
      window.dispatchEvent(new Event('favoritesUpdated'));
      return { needsAuth: false as const };
    },
    [profileId, isSaved, queryClient],
  );

  return {
    savedRows: query.data ?? [],
    savedIds,
    isSaved,
    toggleSaved,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
