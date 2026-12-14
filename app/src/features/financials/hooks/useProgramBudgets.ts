import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { financialsApi, programsApi } from '@api';

/**
 * Program budget vs actual, entered by hand.
 *
 * Slice 0.4d of the overview-first finance plan. `budgets` and
 * `budget_line_items` are already live in prod with tenant-floor RLS, so this
 * needs no migration: an org plans by hand today and a QuickBooks sync later
 * merges into the same rows rather than forking a second ledger.
 *
 * Planned money is one line item per program on the org's ONE active budget.
 * Actual spend is read from `v_program_budget_vs_actual`, which sums
 * `financial_transactions` where `transaction_type = 'expense'` and
 * `program_id` matches - the same column the
 * integrations both write.
 *
 * Every program the org has appears, including ones with nothing planned, so a
 * zero is visibly a zero somebody has not filled in rather than a program that
 * silently vanished. A failed read is never rendered as an empty plan.
 */

export interface ProgramBudgetRow {
  programId: string;
  programName: string;
  /** Line item id when a planned amount exists; null when nothing is planned yet. */
  lineItemId: string | null;
  planned: number;
  actual: number;
  /** planned - actual. Negative means the program is over its plan. */
  variance: number;
}

export interface UseProgramBudgetsResult {
  rows: ProgramBudgetRow[];
  totalPlanned: number;
  totalActual: number;
  /** Id of the active budget, or null when the org has not started one. */
  budgetId: string | null;
  loading: boolean;
  /** True only when a read genuinely failed, distinct from nothing planned. */
  error: boolean;
  saving: boolean;
  /** Set (or clear, with null) the planned amount for one program. */
  setPlanned: (programId: string, amount: number | null) => Promise<boolean>;
  refetch: () => Promise<void>;
}

interface RawProgram {
  id?: unknown;
  name?: unknown;
  program_name?: unknown;
}

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/**
 * `programsApi.list` returns the api.invoke envelope `{ data: { programs: [] } }`,
 * so the payload needs two layers peeled. Peeling one produced the
 * "Program <id>" label bug on the donation side; do not simplify this.
 */
function readPrograms(data: unknown): Array<{ id: string; name: string }> {
  const record = (data ?? {}) as { programs?: RawProgram[] };
  const list: RawProgram[] = Array.isArray(data)
    ? (data as RawProgram[])
    : Array.isArray(record.programs)
      ? record.programs
      : [];
  return list
    .map((p) => ({
      id: String(p.id ?? ''),
      name: String(p.name ?? p.program_name ?? '').trim(),
    }))
    .filter((p) => p.id !== '');
}

export const useProgramBudgets = (
  nonprofitId: string | undefined | null,
): UseProgramBudgetsResult => {
  const [rows, setRows] = useState<ProgramBudgetRow[]>([]);
  const [budgetId, setBudgetId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  // `refetch` reads are keyed by `nonprofitId` but write `rows`/`budgetId`/
  // `error` only after every `await`, so when `nonprofitId` changes while the
  // financials subtree stays mounted (a deep-link boot on a sentinel id, or
  // an in-place org switch on `/dashboard/:id`) two reads overlap and the
  // last to settle used to win. A stale success painted the previous org's
  // programs over the current org's; a stale failure wiped a correctly
  // loaded view with a spurious error banner. `activeOrgRef` holds the
  // latest id (updated during render) and each `refetch` drops its results
  // when the org has moved on, the same guard the sibling financials hooks
  // use (`useComplianceReport`, `useReportingReadiness`).
  const activeOrgRef = useRef(nonprofitId);
  activeOrgRef.current = nonprofitId;

  const refetch = useCallback(async () => {
    if (!nonprofitId) {
      setRows([]);
      setBudgetId(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      // The line-items read is the only one with a real dependency: it needs
      // the active budget's id, which comes from the budgets read alone. Until
      // D1.8d it waited on all three of the first wave, so the slowest of
      // programs and actuals set its start time for no data reason. It now
      // chains on budgets only, and the other two run beside that chain.
      const budgetsThenItems = financialsApi
        .listBudgets({ nonprofit_id: nonprofitId, status: 'active' })
        .then(async (budgetsRes) => {
          const budgets = (budgetsRes.data ?? []) as Array<{ id?: unknown }>;
          const activeId =
            !budgetsRes.error && budgets.length > 0 ? String(budgets[0]?.id ?? '') || null : null;
          const itemsRes = activeId ? await financialsApi.listBudgetLineItems(activeId) : null;
          return { budgetsRes, activeId, itemsRes };
        });
      const [programsRes, actualsRes, { budgetsRes, activeId, itemsRes }] = await Promise.all([
        programsApi.list(nonprofitId),
        financialsApi.listProgramBudgetVsActual(nonprofitId),
        budgetsThenItems,
      ]);
      // A response for an org the user has already left must not write state.
      // Without this guard the last read to settle wins regardless of which
      // org it describes, so a stale success can paint another org's programs
      // or a stale failure can wipe a correctly loaded view.
      if (activeOrgRef.current !== nonprofitId) return;
      // Name WHICH read failed. The alert copy stays generic, but the console
      // used to be the only witness and even it could not say which of four
      // reads produced the boolean.
      const failedReads = [
        programsRes.error && 'nonprofit_programs',
        budgetsRes.error && 'budgets',
        actualsRes.error && 'v_program_budget_vs_actual',
        itemsRes?.error && 'budget_line_items',
      ].filter(Boolean);
      if (failedReads.length > 0) throw new Error(`read failed: ${failedReads.join(', ')}`);

      const programs = readPrograms(programsRes.data);
      setBudgetId(activeId);

      const actualByProgram = new Map<string, { planned: number; actual: number }>();
      for (const raw of (actualsRes.data ?? []) as Array<Record<string, unknown>>) {
        const pid = String(raw.program_id ?? '');
        if (!pid) continue;
        actualByProgram.set(pid, {
          planned: toNumber(raw.planned),
          actual: toNumber(raw.actual),
        });
      }

      const lineItemByProgram = new Map<string, string>(
        ((itemsRes?.data ?? []) as Array<Record<string, unknown>>)
          .filter((item) => String(item.program_id ?? '') !== '')
          .map((item) => [String(item.program_id), String(item.id)]),
      );

      setRows(
        programs.map((program) => {
          const money = actualByProgram.get(program.id) ?? { planned: 0, actual: 0 };
          return {
            programId: program.id,
            programName: program.name || 'Untitled program',
            lineItemId: lineItemByProgram.get(program.id) ?? null,
            planned: money.planned,
            actual: money.actual,
            variance: money.planned - money.actual,
          };
        }),
      );
    } catch (err) {
      console.error('[useProgramBudgets]', (err as Error).message);
      // A late failure from a previous org must not wipe the current org's
      // correctly loaded rows or raise a spurious error banner.
      if (activeOrgRef.current !== nonprofitId) return;
      setRows([]);
      setBudgetId(null);
      setError(true);
    } finally {
      // Only the request for the current org owns `loading`; a stale request
      // clearing it would prematurely hide the spinner while the current org
      // is still loading.
      if (activeOrgRef.current === nonprofitId) setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  /**
   * Write one program's planned amount. Creates the org's active budget on the
   * first save so nobody has to understand budget periods before they can plan
   * a number. Passing null removes the line item.
   */
  const setPlanned = useCallback(
    async (programId: string, amount: number | null): Promise<boolean> => {
      if (!nonprofitId) return false;
      setSaving(true);
      try {
        const existing = rows.find((r) => r.programId === programId);

        if (amount === null) {
          if (!existing?.lineItemId) return true;
          const { error: deleteError } = await financialsApi.deleteBudgetLineItem(
            existing.lineItemId,
          );
          if (deleteError) return false;
          await refetch();
          return true;
        }

        let targetBudgetId = budgetId;
        if (!targetBudgetId) {
          const year = new Date().getUTCFullYear();
          const { data, error: createError } = await financialsApi.createBudget({
            nonprofit_id: nonprofitId,
            name: `${year} operating budget`,
            fiscal_year: year,
            status: 'active',
            total_amount: 0,
          });
          const created = Array.isArray(data) ? data[0] : data;
          const createdId = created ? String((created as { id?: unknown }).id ?? '') : '';
          if (createError || !createdId) return false;
          targetBudgetId = createdId;
          setBudgetId(createdId);
        }

        const { error: writeError } = existing?.lineItemId
          ? await financialsApi.updateBudgetLineItem(existing.lineItemId, {
              planned_amount: amount,
            })
          : await financialsApi.createBudgetLineItem({
              nonprofit_id: nonprofitId,
              budget_id: targetBudgetId,
              program_id: programId,
              planned_amount: amount,
            });
        if (writeError) return false;

        await refetch();
        return true;
      } catch {
        return false;
      } finally {
        setSaving(false);
      }
    },
    [nonprofitId, rows, budgetId, refetch],
  );

  const { totalPlanned, totalActual } = useMemo(
    () => ({
      totalPlanned: rows.reduce((sum, r) => sum + r.planned, 0),
      totalActual: rows.reduce((sum, r) => sum + r.actual, 0),
    }),
    [rows],
  );

  return {
    rows,
    totalPlanned,
    totalActual,
    budgetId,
    loading,
    error,
    saving,
    setPlanned,
    refetch,
  };
};

export default useProgramBudgets;
