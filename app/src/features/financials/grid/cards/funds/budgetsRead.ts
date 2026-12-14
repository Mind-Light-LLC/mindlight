/**
 * The active budget behind Program budgets, read once per organization and cached
 * (maps/finances.md: `useProgramBudgets` is uncached and keeps only the budget's id, so its
 * period never reaches a face). The Budget vs Actual report's own reads: the one active
 * budget with its period, its line items and the programs. A failed read is an error.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { financialsApi, programsApi } from '@api';
import type * as Report from '../../../tabs/reporting/budget-vs-actual/budgetVsActualModel';

export interface ActiveBudget {
  /** The organization's one active budget, as the report reads it. Null before one is started. */
  budget: Report.BudgetRecord | null;
  lines: readonly Report.BudgetLine[];
  programs: readonly Report.ProgramName[];
}

export interface ActiveBudgetRead {
  status: 'loading' | 'error' | 'ready';
  value: ActiveBudget | null;
  retry: () => void;
}

export const activeBudgetKey = (nonprofitId: string | null) =>
  ['financials', 'card-grid', 'active-budget', nonprofitId] as const;

type Row = Record<string, unknown>;
const rowsOf = (data: unknown): Row[] => (Array.isArray(data) ? (data as Row[]) : []);
const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
const money = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

function budgetFrom(raw: Row | undefined): Report.BudgetRecord | null {
  if (!raw) return null;
  return {
    id: String(raw.id ?? ''),
    name: text(raw.name) ?? 'Budget',
    status: text(raw.status) ?? 'active',
    fiscalYear: typeof raw.fiscal_year === 'number' ? raw.fiscal_year : null,
    periodStart: text(raw.period_start),
    periodEnd: text(raw.period_end),
    totalAmount: money(raw.total_amount),
  };
}

export async function fetchActiveBudget(nonprofitId: string): Promise<ActiveBudget> {
  const budgets = await financialsApi.listBudgets({ nonprofit_id: nonprofitId, status: 'active' });
  if (budgets.error) throw new Error('The active budget could not be read.');
  const budget = budgetFrom(rowsOf(budgets.data)[0]);
  const [items, programs] = await Promise.all([
    budget ? financialsApi.listBudgetLineItems(budget.id) : Promise.resolve(null),
    programsApi.list(nonprofitId),
  ]);
  if (items?.error || programs.error) {
    throw new Error('The budget lines or the programs could not be read.');
  }
  return {
    budget,
    lines: rowsOf(items?.data).map((item) => ({
      id: String(item.id ?? ''),
      programId: text(item.program_id),
      category: text(item.category),
      plannedAmount: money(item.planned_amount),
    })),
    programs: rowsOf(programs.data?.programs)
      .map((program) => ({ id: String(program.id ?? ''), name: String(program.name ?? '').trim() }))
      .filter((program) => program.id !== ''),
  };
}

const noOrganization = (): Promise<ActiveBudget> =>
  Promise.reject(new Error('No organization is open.'));

export function useActiveBudget(nonprofitId: string | null): ActiveBudgetRead {
  const query = useQuery({
    queryKey: activeBudgetKey(nonprofitId),
    queryFn: () => (nonprofitId ? fetchActiveBudget(nonprofitId) : noOrganization()),
    enabled: nonprofitId !== null,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  return {
    status: query.isError ? 'error' : query.isPending ? 'loading' : 'ready',
    value: query.data ?? null,
    retry: () => void query.refetch(),
  };
}

/** Reads the active budget again, for after a pop-up in which the plan can change. */
export function useRereadActiveBudget(nonprofitId: string | null): () => void {
  const client = useQueryClient();
  return useCallback(
    () => void client.invalidateQueries({ queryKey: activeBudgetKey(nonprofitId) }),
    [client, nonprofitId],
  );
}
