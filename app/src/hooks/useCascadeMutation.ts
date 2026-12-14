import {
  useMutation,
  useQueryClient,
  type UseMutationOptions,
  type UseMutationResult,
  type QueryClient,
} from '@tanstack/react-query';
import { CASCADE_MAP, type Domain, type QueryKey } from '@lib/cascadeMap';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * useCascadeMutation — Cross-Domain Cache Invalidation Hook
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Drop-in replacement for TanStack's useMutation that automatically
 * invalidates related domain caches when a mutation succeeds.
 *
 * Usage:
 *   const updateGrant = useCascadeMutation({
 *       mutationFn: ({ id, data }) => grantsApi.update(id, data),
 *       domain: 'grants',          // ← TypeScript enforces valid domains
 *       nonprofitId,
 *       primaryKeys: [queryKeys.grants.list(nonprofitId)],
 *   });
 *
 * What happens on success:
 *   1. Primary keys are invalidated (the entity that changed)
 *   2. CASCADE_MAP[domain](nonprofitId) keys are invalidated (related data)
 *   3. Only currently-mounted queries refetch — others wait until viewed
 */

// ─── Types ───────────────────────────────────────────────────────────

export interface CascadeEvent {
  /** The data domain that was mutated. */
  domain: Domain;
  /** The nonprofit this mutation belongs to. */
  nonprofitId: string;
  /** All query keys that were cascade-invalidated. */
  cascadedKeys: QueryKey[];
  /** The data returned by the mutation (if any). */
  mutationData: unknown;
}

export interface CascadeMutationOptions<TData, TError, TVariables, TContext> extends Omit<
  UseMutationOptions<TData, TError, TVariables, TContext>,
  'onSettled'
> {
  /** The data domain being mutated (e.g., 'grants', 'donations'). */
  domain: Domain;
  /** The nonprofit ID for scoping cascade invalidation. */
  nonprofitId: string;
  /** Query keys for the entity being directly mutated. */
  primaryKeys?: QueryKey[];
  /**
   * Optional callback fired after cascade invalidation completes.
   * Use this for Phil AI triggers, analytics, notifications, etc.
   */
  onCascade?: (event: CascadeEvent) => void;
  /** Standard onSettled — called after primary + cascade invalidation. */
  onSettled?: (
    data: TData | undefined,
    error: TError | null,
    variables: TVariables | undefined,
    context: TContext | undefined,
  ) => void;
}

// ─── Hook ────────────────────────────────────────────────────────────

export function useCascadeMutation<
  TData = unknown,
  TError = Error,
  TVariables = void,
  TContext = unknown,
>({
  domain,
  nonprofitId,
  primaryKeys = [],
  onCascade,
  onSettled: userOnSettled,
  ...mutationOptions
}: CascadeMutationOptions<TData, TError, TVariables, TContext>): UseMutationResult<
  TData,
  TError,
  TVariables,
  TContext
> {
  const queryClient: QueryClient = useQueryClient();

  return useMutation<TData, TError, TVariables, TContext>({
    ...mutationOptions,
    onSettled: async (data, error, variables, context) => {
      // 1. Invalidate primary keys (the entity that was mutated)
      for (const key of primaryKeys) {
        await queryClient.invalidateQueries({ queryKey: key as readonly unknown[] });
      }

      // 2. Cascade: invalidate all related domain caches
      const cascadeKeys = CASCADE_MAP[domain]?.(nonprofitId) ?? [];
      for (const key of cascadeKeys) {
        // Fire and forget — these can happen in parallel
        queryClient.invalidateQueries({ queryKey: key as readonly unknown[] });
      }

      // 3. Notify cascade listeners (Phil AI triggers, analytics, etc.)
      if (onCascade && !error) {
        onCascade({
          domain,
          nonprofitId,
          cascadedKeys: cascadeKeys,
          mutationData: data,
        });
      }

      // 4. Call the user's onSettled if provided
      userOnSettled?.(data, error, variables, context);
    },
  });
}
