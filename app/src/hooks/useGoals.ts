/**
 * useGoals Hook (TanStack Query)
 *
 * Manages financial goals for a nonprofit with CRUD + optimistic updates.
 * NO MOCK DATA - returns real data or empty state.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCascadeMutation } from './useCascadeMutation';
import { financialsApi } from '@api';
import { calculateGoalProgress } from '@lib/financial';
import { queryKeys } from '@lib/queryKeys';

// ── Fetch Function ───────────────────────────────────────────────────────────

interface GoalRecord {
  id: string;
  [key: string]: unknown;
}

interface GoalInput {
  name: string;
  goal_type?: string;
  target_amount: number;
  current_amount?: number;
  description?: string;
  target_date?: string | null;
}

const fetchGoals = async (nonprofitId: string | undefined | null) => {
  const { data, error } = await financialsApi.listGoals(nonprofitId);

  if (error) {
    // Table might not exist yet — treat as empty, not error
    console.warn('Goals table not ready:', error.message);
    return [];
  }
  return data || [];
};

// ── Hook ─────────────────────────────────────────────────────────────────────

export const useGoals = (nonprofitId: string | undefined | null) => {
  const queryClient = useQueryClient();
  const goalsKey = queryKeys.goals.list(nonprofitId);

  // ── Query ────────────────────────────────────────────────────────────────
  const {
    data: goals = [],
    isLoading: loading,
    error,
    refetch,
  } = useQuery({
    queryKey: goalsKey,
    queryFn: () => fetchGoals(nonprofitId),
    enabled: !!nonprofitId,
    staleTime: 5 * 60 * 1000,
  });

  const hasData = goals.length > 0;

  // ── Add Goal (Optimistic + Cascade) ──────────────────────────────────────
  const addMutation = useCascadeMutation<
    GoalRecord | undefined,
    Error,
    GoalInput,
    { previous: unknown }
  >({
    domain: 'goals',
    nonprofitId,
    primaryKeys: [goalsKey],
    mutationFn: async (goal) => {
      const { data, error } = await financialsApi.createGoal({
        nonprofit_id: nonprofitId,
        name: goal.name,
        goal_type: goal.goal_type || 'custom',
        target_amount: goal.target_amount,
        current_amount: goal.current_amount || 0,
        description: goal.description,
        target_date: goal.target_date,
      });
      if (error) throw error;
      return data;
    },
    onMutate: async (newGoal) => {
      await queryClient.cancelQueries({ queryKey: goalsKey });
      const previous = queryClient.getQueryData(goalsKey);
      queryClient.setQueryData(goalsKey, (old: GoalRecord[] = []) => [
        {
          id: `temp-${Date.now()}`,
          nonprofit_id: nonprofitId,
          ...newGoal,
          current_amount: newGoal.current_amount || 0,
          created_at: new Date().toISOString(),
        },
        ...old,
      ]);
      return { previous };
    },
    onError: (_err, _goal, context) => {
      queryClient.setQueryData(goalsKey, context?.previous);
    },
  });

  // ── Update Goal (Optimistic + Cascade) ───────────────────────────────────
  const updateMutation = useCascadeMutation<
    void,
    Error,
    { goalId: string; updates: Partial<GoalInput> },
    { previous: unknown }
  >({
    domain: 'goals',
    nonprofitId,
    primaryKeys: [goalsKey],
    mutationFn: async ({ goalId, updates }) => {
      const { error } = await financialsApi.updateGoal(goalId, updates);
      if (error) throw error;
    },
    onMutate: async ({ goalId, updates }) => {
      await queryClient.cancelQueries({ queryKey: goalsKey });
      const previous = queryClient.getQueryData(goalsKey);
      queryClient.setQueryData(goalsKey, (old: GoalRecord[] = []) =>
        old.map((g) => (g.id === goalId ? { ...g, ...updates } : g)),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      queryClient.setQueryData(goalsKey, context?.previous);
    },
  });

  // ── Delete Goal (soft-delete via status + Cascade) ──────────────────────
  const deleteMutation = useCascadeMutation<void, Error, string, { previous: unknown }>({
    domain: 'goals',
    nonprofitId,
    primaryKeys: [goalsKey],
    mutationFn: async (goalId) => {
      const { error } = await financialsApi.softDeleteGoal(goalId);
      if (error) throw error;
    },
    onMutate: async (goalId: string) => {
      await queryClient.cancelQueries({ queryKey: goalsKey });
      const previous = queryClient.getQueryData(goalsKey);
      queryClient.setQueryData(goalsKey, (old: GoalRecord[] = []) =>
        old.filter((g) => g.id !== goalId),
      );
      return { previous };
    },
    onError: (_err, _goalId, context) => {
      queryClient.setQueryData(goalsKey, context?.previous);
    },
  });

  // ── Wrapped functions (preserve original return signatures) ──────────────
  const addGoal = async (goal) => {
    try {
      const data = await addMutation.mutateAsync(goal);
      return { success: true, data };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const updateGoal = async (goalId, updates) => {
    try {
      await updateMutation.mutateAsync({ goalId, updates });
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const updateProgress = (goalId, newAmount) => updateGoal(goalId, { current_amount: newAmount });

  const deleteGoal = async (goalId) => {
    try {
      await deleteMutation.mutateAsync(goalId);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  // Stats computed from cached data
  const goalStats = calculateGoalProgress(goals);

  return {
    goals,
    loading,
    error: error?.message || null,
    hasData,
    isEmpty: !hasData && !loading,
    addGoal,
    updateGoal,
    updateProgress,
    deleteGoal,
    refetch,
    stats: { ...goalStats },
  };
};
