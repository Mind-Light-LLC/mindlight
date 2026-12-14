import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { financialsApi, grantsApi, programsApi } from '@api';
import type { FundClassRow } from './ClassBalancePanel';

type ProgramRowLike = { id?: string | null; name?: string | null };

const extractProgramRows = (payload: unknown): ProgramRowLike[] => {
  const unwrap = (value: unknown, depth: number): ProgramRowLike[] | null => {
    if (Array.isArray(value)) return value as ProgramRowLike[];
    if (!value || typeof value !== 'object' || depth <= 0) return null;
    const { data, programs } = value as { data?: unknown; programs?: unknown };
    return unwrap(programs, depth - 1) ?? unwrap(data, depth - 1);
  };
  return unwrap(payload, 3) ?? [];
};

/**
 * Supporting reads for the Fund Balances workplace: ledger class totals,
 * program labels, grant links, and donation inflows by fund_id.
 */
export const useFundWorkplaceData = (nonprofitId: string | undefined | null) => {
  const classQuery = useQuery({
    queryKey: ['financials', 'fund-class-balances', nonprofitId],
    queryFn: async () => {
      const { data, error } = await financialsApi.listFundClassBalances(nonprofitId as string);
      if (error) throw error;
      return (data || []) as FundClassRow[];
    },
    enabled: Boolean(nonprofitId),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const programsQuery = useQuery({
    queryKey: ['financials', 'fund-program-labels', nonprofitId],
    queryFn: async () => {
      const result = await programsApi.list(nonprofitId as string);
      const labels: Record<string, string> = {};
      for (const row of extractProgramRows(result)) {
        if (row?.id && row?.name) labels[row.id] = row.name;
      }
      return labels;
    },
    enabled: Boolean(nonprofitId),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const grantsQuery = useQuery({
    queryKey: ['financials', 'fund-grant-links', nonprofitId],
    queryFn: async () => {
      const { data, error } = await grantsApi.listApplicationsEnriched(nonprofitId as string);
      if (error) throw error;
      const byFund: Record<string, string[]> = {};
      for (const row of (data || []) as Array<Record<string, unknown>>) {
        const fundId = row.fund_id as string | null | undefined;
        if (!fundId) continue;
        const opp = row.grant_opportunity as
          { funder_name?: string | null; title?: string | null } | null | undefined;
        const label =
          opp?.title ||
          opp?.funder_name ||
          (typeof row.amount_awarded === 'number'
            ? `Award $${Number(row.amount_awarded).toLocaleString()}`
            : null) ||
          (row.status as string) ||
          'Linked grant';
        if (!byFund[fundId]) byFund[fundId] = [];
        byFund[fundId].push(String(label).slice(0, 48));
      }
      return byFund;
    },
    enabled: Boolean(nonprofitId),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const inflowsQuery = useQuery({
    queryKey: ['financials', 'fund-donation-inflows', nonprofitId],
    queryFn: async () => {
      const { data, error } = await financialsApi.listAllDonations(nonprofitId as string);
      if (error) throw error;
      const byFund: Record<string, number> = {};
      for (const row of (data || []) as Array<Record<string, unknown>>) {
        const fundId = row.fund_id as string | null | undefined;
        if (!fundId) continue;
        const status = String(row.status || '').toLowerCase();
        if (status && status !== 'completed' && status !== 'succeeded' && status !== 'paid') {
          continue;
        }
        byFund[fundId] = (byFund[fundId] || 0) + Number(row.amount || 0);
      }
      return byFund;
    },
    enabled: Boolean(nonprofitId),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const inflowByFund = useMemo(() => {
    const map: Record<string, number | null> = { ...(inflowsQuery.data || {}) };
    return map;
  }, [inflowsQuery.data]);

  return {
    classRows: classQuery.data || [],
    classLoading: classQuery.isLoading,
    classError: classQuery.error?.message || null,
    programLabels: programsQuery.data || {},
    grantLabelsByFund: grantsQuery.data || {},
    inflowByFund,
  };
};
