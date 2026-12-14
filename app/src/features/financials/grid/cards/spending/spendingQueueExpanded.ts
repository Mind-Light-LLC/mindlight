/**
 * Expanded action-queue model for `spending` plus shared dual-control policy reader.
 * Reads live FinanceCardData, enforces restricted attribution on grant-linked coding,
 * and routes coding writes through `financialsApi.updateTransaction`.
 */
import { useEffect, useMemo, useState } from 'react';
import { financialsApi } from '@api';
import { financeApprovalApi } from '@api/domains/approvals';
import {
  clampStencilText,
  compactSlotMoney,
  type ActionQueueModel,
  type ExpandedAction,
  type ExpandedStencilContext,
} from '@features/widgets';
import { assertRestrictedAttribution } from '../../../utils/restrictedAttributionGuard';
import { useFinanceCardData, type FinanceCardData } from '../../financeCardData';
import {
  buildVendorSpendMemoDraft,
  filterSpendingExpenses,
  openFinanceSidePortalDraft,
  type SpendingDeskFilter,
} from './spendingWorkbenchesModel';

export const DEFAULT_DUAL_CONTROL_CENTS = 500_000;

type LocalTxnPatch = {
  category?: string;
  program_id?: string | null;
  program_area?: string | null;
  function_type?: string | null;
};

type EnrichedTxn = FinanceCardData['transactions'][number] & {
  function_type?: string | null;
  grant_id?: string | null;
};

export function useDualControlPolicy(
  nonprofitId: string | null,
  entityType: 'invoice' | 'expense_request',
): { thresholdCents: number; requiredApprovals: number } {
  const [policy, setPolicy] = useState({
    thresholdCents: DEFAULT_DUAL_CONTROL_CENTS,
    requiredApprovals: 2,
  });
  useEffect(() => {
    if (!nonprofitId || typeof financeApprovalApi?.getPolicy !== 'function') return undefined;
    let cancelled = false;
    void (async () => {
      try {
        const res = await financeApprovalApi.getPolicy(nonprofitId, entityType);
        const raw = res?.data as
          { threshold_minor_units?: unknown; required_approvals?: unknown } | undefined;
        if (!cancelled && raw && typeof raw.threshold_minor_units === 'number') {
          setPolicy({
            thresholdCents: raw.threshold_minor_units,
            requiredApprovals:
              typeof raw.required_approvals === 'number' && raw.required_approvals >= 2
                ? raw.required_approvals
                : 2,
          });
        }
      } catch {
        // Keep $5,000 dual-control default when policy lookup is unavailable.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, entityType]);
  return policy;
}

export function orgDisplayName(data: FinanceCardData): string | null {
  const raw = (data.nonprofit as { name?: unknown } | undefined)?.name;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

export function useSpendingExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useFinanceCardData();
  const initialLens = (ctx.initialFilter?.category as SpendingDeskFilter | undefined) ?? 'all';
  const [lens, setLens] = useState<SpendingDeskFilter>(
    initialLens === 'uncategorized' || initialLens === 'program' || initialLens === 'operations'
      ? initialLens
      : 'all',
  );
  const [patches, setPatches] = useState<Record<string, LocalTxnPatch>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const merged = useMemo<EnrichedTxn[]>(() => {
    return (data.transactions ?? []).map((tx, index) => {
      const id = String(tx.id ?? `row-${index}`);
      return patches[id] ? ({ ...tx, ...patches[id] } as EnrichedTxn) : (tx as EnrichedTxn);
    });
  }, [data.transactions, patches]);

  const allExpenses = useMemo(() => filterSpendingExpenses(merged, 'all'), [merged]);
  const uncoded = useMemo(() => filterSpendingExpenses(merged, 'uncategorized'), [merged]);
  const programRows = useMemo(() => filterSpendingExpenses(merged, 'program'), [merged]);
  const visible = useMemo(() => filterSpendingExpenses(merged, lens).slice(0, 20), [merged, lens]);
  const totalSpend = allExpenses.reduce((sum, tx) => sum + Math.abs(Number(tx.amount) || 0), 0);

  if (data.readiness.state === 'loading') {
    return { loading: true, kpis: [], rows: [], zeroLine: 'Loading spending.' };
  }
  if (data.readiness.state === 'error') {
    return {
      error: 'Spending could not be loaded.',
      kpis: [],
      rows: [],
      zeroLine: 'Spending could not be loaded.',
    };
  }

  const summary = ctx.visibility === 'summary';
  const kpis = [
    { label: 'Recorded spend', value: compactSlotMoney(totalSpend, 'header') },
    { label: 'Needs coding', value: String(uncoded.length) },
    { label: 'Program coded', value: String(programRows.length) },
  ];

  const rows: ActionQueueModel['rows'] = summary
    ? allExpenses.length > 0
      ? [
          {
            id: 'summary-uncoded',
            primary: 'Charges needing coding',
            secondary: `${uncoded.length} of ${allExpenses.length} recorded charges`,
            chip: uncoded.length > 0 ? 'Needs coding' : 'Sorted',
            amount: compactSlotMoney(
              uncoded.reduce((s, tx) => s + Math.abs(Number(tx.amount) || 0), 0),
              'pill',
            ),
            actions: [],
          },
        ]
      : []
    : visible.map((tx, index) => {
        const id = String(tx.id ?? `tx-${index}`);
        const label = String(tx.vendor_name || tx.description || 'Recorded charge').trim();
        const absAmount = Math.abs(Number(tx.amount) || 0);
        const dateStr = String(tx.transaction_date ?? '').slice(0, 10);
        const bucket = String(tx.program_area || tx.category || 'Uncategorized');
        const isProgram = Boolean(
          tx.program_id || tx.program_area || tx.function_type === 'program',
        );
        const isOps = tx.function_type === 'management' || tx.function_type === 'fundraising';
        const chip = isProgram ? 'Program' : isOps ? 'Operations' : 'Needs coding';
        const rowActions: ExpandedAction[] = [
          {
            id: 'code-program',
            label: isProgram ? 'Program' : 'Code program',
            tone: isProgram ? 'done' : 'primary',
            disabled: busyId === id || isProgram,
          },
          {
            id: 'code-ops',
            label: isOps ? 'Operations' : 'Code ops',
            tone: isOps ? 'done' : 'outline',
            disabled: busyId === id || isOps,
          },
        ];
        return {
          id,
          primary: clampStencilText(label, 'rowTitle'),
          secondary: clampStencilText([dateStr, bucket].filter(Boolean).join(' · '), 'rowTitle'),
          chip: clampStencilText(chip, 'chip'),
          amount: compactSlotMoney(absAmount, 'pill'),
          actions: rowActions,
        };
      });

  const onAction = async (event: { actionId: string; itemId?: string }) => {
    if (ctx.readOnlyActor) return;
    setActionError(null);
    if (event.actionId === 'memo') {
      openFinanceSidePortalDraft(
        buildVendorSpendMemoDraft(merged, orgDisplayName(data)),
        ctx.collapse,
      );
      return;
    }
    if (!event.itemId) return;
    const target = merged.find((tx, idx) => String(tx.id ?? `tx-${idx}`) === event.itemId);
    if (!target) return;
    const isProgram = event.actionId === 'code-program';
    const nextProgramId = isProgram ? (target.program_id ?? null) : null;
    if (isProgram && target.grant_id) {
      const guard = assertRestrictedAttribution({
        grantId: target.grant_id,
        programId: nextProgramId,
      });
      if ('message' in guard) {
        setActionError(guard.message);
        return;
      }
    }
    const patch: LocalTxnPatch = isProgram
      ? {
          category: 'Program Supplies',
          program_id: nextProgramId,
          program_area: target.program_area || 'Core Program',
          function_type: 'program',
        }
      : {
          category: 'Operations and Admin',
          program_id: null,
          program_area: null,
          function_type: 'management',
        };
    setBusyId(event.itemId);
    try {
      if (typeof financialsApi.updateTransaction === 'function') {
        const res = await financialsApi.updateTransaction(event.itemId, patch);
        if (res?.error) {
          setActionError((res.error as { message?: string }).message || 'Could not code charge.');
          return;
        }
      }
      setPatches((prev) => ({ ...prev, [event.itemId as string]: patch }));
      setStatusNote(isProgram ? 'Coded to Program' : 'Coded to Operations');
      ctx.onDataMutated?.(['spending', 'funds', 'budgets']);
      void data.readiness.retry();
    } catch (err) {
      setActionError((err as Error)?.message || 'Could not code charge.');
    } finally {
      setBusyId(null);
    }
  };

  return {
    headline: compactSlotMoney(totalSpend, 'header'),
    statusPill: clampStencilText(
      statusNote ?? (uncoded.length > 0 ? `${uncoded.length} to sort` : 'All sorted'),
      'chip',
    ),
    error: actionError ?? undefined,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'uncategorized', label: 'Needs coding' },
        { id: 'program', label: 'Program' },
        { id: 'operations', label: 'Operations' },
      ],
    },
    headerActions: summary ? undefined : [{ id: 'memo', label: 'Spend memo', tone: 'outline' }],
    kpis,
    rows,
    zeroLine: 'Every charge on record is sorted.',
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setLens(ev.chipId as SpendingDeskFilter);
      },
      onAction,
    },
  };
}
