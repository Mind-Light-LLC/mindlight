import { useContext } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { DEFAULT_PHIL_AUTONOMY_LEVEL, fetchPhilAutonomyLevel, type PhilAutonomyLevel } from '@api';

/**
 * The workspace's Phil autonomy level, read-only, for display (the reply
 * footer's permission chip). Settings > Team owns writes (`usePhilAutonomySetting`).
 *
 * Fail-safe: while loading, when disabled, without an organization, or on any
 * read fault it reports `ask`, the most careful level, so a chip can only ever
 * understate what Phil may do. One cached read per workspace, shared by every
 * reply in the thread, and none at all until a caller enables it.
 */

const AUTONOMY_STALE_MS = 5 * 60_000;
const fallbackQueryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

export function usePhilAutonomyLevel(
  nonprofitId: string | null | undefined,
  enabled = true,
): PhilAutonomyLevel {
  const contextQueryClient = useContext(QueryClientContext);
  const orgId = nonprofitId?.trim() ?? '';
  const queryEnabled = enabled && orgId.length > 0 && Boolean(contextQueryClient);
  const query = useQuery(
    {
      queryKey: ['workspace', orgId, 'philAutonomyLevel'],
      queryFn: () => fetchPhilAutonomyLevel(orgId),
      enabled: queryEnabled,
      staleTime: AUTONOMY_STALE_MS,
      retry: false,
    },
    contextQueryClient ?? fallbackQueryClient,
  );
  if (!queryEnabled || query.isError) return DEFAULT_PHIL_AUTONOMY_LEVEL;
  return query.data ?? DEFAULT_PHIL_AUTONOMY_LEVEL;
}
