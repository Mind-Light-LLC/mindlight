/**
 * useFunds Hook (TanStack Query)
 *
 * Manages nonprofit funds with full CRUD and optimistic updates.
 * Migrated from raw useState/useEffect for:
 * - Automatic caching & deduplication
 * - Optimistic UI updates (instant visual feedback on mutations)
 * - Automatic cache invalidation after mutations
 */
import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCascadeMutation } from './useCascadeMutation';
import { financialsApi } from '@api';
import { queryKeys } from '@lib/queryKeys';

// ── Fetch Function ───────────────────────────────────────────────────────────

interface FundRecord {
  id: string;
  nonprofit_id?: string | null;
  name: string;
  type: 'unrestricted' | 'temporarily' | 'permanently' | string;
  balance?: number | null;
  starting_balance?: number;
  donation_inflows?: number;
  ledger_inflows?: number;
  tagged_expenses?: number;
  released_amount?: number;
  opening_balance?: number;
  spent_to_date?: number;
  remaining_balance?: number;
  description?: string | null;
  expires_at?: string | null;
  created_at?: string;
  [key: string]: unknown;
}

interface FundInput {
  name: string;
  type: string;
  balance?: number;
  description?: string;
  expires_at?: string | null;
}

const fetchFunds = async (nonprofitId: string | undefined | null): Promise<FundRecord[]> => {
  const { data, error } = await financialsApi.listFunds(nonprofitId as string);

  if (error) throw error;
  const rows = (data || []) as FundRecord[];
  if (
    !nonprofitId ||
    rows.length === 0 ||
    typeof financialsApi.listNamedFundBalances !== 'function'
  ) {
    return rows;
  }

  try {
    const rollupRes = await financialsApi.listNamedFundBalances(nonprofitId);
    if (!rollupRes || rollupRes.error || !Array.isArray(rollupRes.data)) {
      return rows;
    }
    const rollupByFundId = new Map<string, Record<string, unknown>>();
    for (const row of rollupRes.data) {
      if (row && typeof row === 'object' && 'fund_id' in row && row.fund_id != null) {
        rollupByFundId.set(String(row.fund_id), row as unknown as Record<string, unknown>);
      }
    }
    if (rollupByFundId.size === 0) {
      return rows;
    }
    return rows.map((f) => {
      const r = rollupByFundId.get(String(f.id));
      if (!r) return f;
      return {
        ...f,
        starting_balance: Number(r.starting_balance ?? f.balance ?? 0),
        donation_inflows: Number(r.donation_inflows ?? 0),
        ledger_inflows: Number(r.ledger_inflows ?? 0),
        tagged_expenses: Number(r.tagged_expenses ?? 0),
        released_amount: Number(r.released_amount ?? 0),
        opening_balance: Number(r.opening_balance ?? f.balance ?? 0),
        spent_to_date: Number(r.spent_to_date ?? 0),
        remaining_balance: Number(r.remaining_balance ?? f.balance ?? 0),
        balance: Number(r.remaining_balance ?? f.balance ?? 0),
      };
    });
  } catch {
    return rows;
  }
};

// ── Hook ─────────────────────────────────────────────────────────────────────

export const useFunds = (nonprofitId: string | undefined | null) => {
  const queryClient = useQueryClient();
  const fundsKey = queryKeys.funds.list(nonprofitId);

  // ── Query ────────────────────────────────────────────────────────────────
  const {
    data: funds = [],
    isLoading: loading,
    status,
    error,
    refetch,
  } = useQuery({
    queryKey: fundsKey,
    queryFn: () => fetchFunds(nonprofitId),
    enabled: !!nonprofitId,
    staleTime: 5 * 60 * 1000,
  });

  // ── Derived Totals (computed from cache) ─────────────────────────────────
  const totals = useMemo(() => {
    const unrestricted = funds
      .filter((f) => f.type === 'unrestricted')
      .reduce((sum, f) => sum + Number(f.balance || 0), 0);
    const temporarily = funds
      .filter((f) => f.type === 'temporarily')
      .reduce((sum, f) => sum + Number(f.balance || 0), 0);
    const permanently = funds
      .filter((f) => f.type === 'permanently')
      .reduce((sum, f) => sum + Number(f.balance || 0), 0);

    return {
      unrestricted,
      temporarily,
      permanently,
      total: unrestricted + temporarily + permanently,
    };
  }, [funds]);

  // ── Add Fund (Optimistic + Cascade) ────────────────────────────────────
  const addMutation = useCascadeMutation<
    FundRecord | undefined,
    Error,
    FundInput,
    { previous: unknown }
  >({
    domain: 'funds',
    nonprofitId,
    primaryKeys: [fundsKey],
    mutationFn: async (fund) => {
      const { data, error } = await financialsApi.createFund({
        nonprofit_id: nonprofitId,
        name: fund.name,
        type: fund.type,
        balance: fund.balance || 0,
        description: fund.description,
        expires_at: fund.expires_at || null,
      });
      if (error) throw error;
      return data;
    },
    onMutate: async (newFund) => {
      await queryClient.cancelQueries({ queryKey: fundsKey });
      const previous = queryClient.getQueryData(fundsKey);
      queryClient.setQueryData(fundsKey, (old: FundRecord[] = []) => [
        {
          id: `temp-${Date.now()}`,
          nonprofit_id: nonprofitId,
          ...newFund,
          created_at: new Date().toISOString(),
        },
        ...old,
      ]);
      return { previous };
    },
    onError: (_err, _fund, context) => {
      const previous = context?.previous;
      if (previous !== undefined) {
        queryClient.setQueryData(fundsKey, previous);
      } else {
        queryClient.removeQueries({ queryKey: fundsKey });
      }
    },
  });

  // ── Update Fund (Optimistic + Cascade) ─────────────────────────────────
  const updateMutation = useCascadeMutation<
    void,
    Error,
    { fundId: string; updates: Partial<FundInput> },
    { previous: unknown }
  >({
    domain: 'funds',
    nonprofitId,
    primaryKeys: [fundsKey],
    mutationFn: async ({ fundId, updates }) => {
      const { error } = await financialsApi.updateFund(fundId, updates);
      if (error) throw error;
    },
    onMutate: async ({ fundId, updates }) => {
      await queryClient.cancelQueries({ queryKey: fundsKey });
      const previous = queryClient.getQueryData(fundsKey);
      queryClient.setQueryData(fundsKey, (old: FundRecord[] = []) =>
        old.map((f) => (f.id === fundId ? { ...f, ...updates } : f)),
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      const previous = context?.previous;
      if (previous !== undefined) {
        queryClient.setQueryData(fundsKey, previous);
      } else {
        queryClient.removeQueries({ queryKey: fundsKey });
      }
    },
  });

  // ── Delete Fund (Optimistic + Cascade) ─────────────────────────────────
  const deleteMutation = useCascadeMutation<void, Error, string, { previous: unknown }>({
    domain: 'funds',
    nonprofitId,
    primaryKeys: [fundsKey],
    mutationFn: async (fundId) => {
      const { error } = await financialsApi.deleteFund(fundId);
      if (error) throw error;
    },
    onMutate: async (fundId: string) => {
      await queryClient.cancelQueries({ queryKey: fundsKey });
      const previous = queryClient.getQueryData(fundsKey);
      queryClient.setQueryData(fundsKey, (old: FundRecord[] = []) =>
        old.filter((f) => f.id !== fundId),
      );
      return { previous };
    },
    onError: (_err, _fundId, context) => {
      const previous = context?.previous;
      if (previous !== undefined) {
        queryClient.setQueryData(fundsKey, previous);
      } else {
        queryClient.removeQueries({ queryKey: fundsKey });
      }
    },
  });

  // ── Wrapped mutation functions (preserve original API) ───────────────────
  const addFund = async (fund) => {
    try {
      await addMutation.mutateAsync(fund);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const updateFund = async (fundId, updates) => {
    try {
      await updateMutation.mutateAsync({ fundId, updates });
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const deleteFund = async (fundId) => {
    try {
      await deleteMutation.mutateAsync(fundId);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  return {
    funds,
    totals,
    loading,
    status,
    error: error?.message || null,
    addFund,
    updateFund,
    deleteFund,
    refetch,
    isSaving: addMutation.isPending || updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
};
