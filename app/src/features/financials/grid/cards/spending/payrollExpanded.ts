/**
 * Expanded dossier-split model for `payroll`.
 * Reads `payrollAllocations` from `useFinanceCardData`, groups pay periods via
 * `groupPayrollPeriods`, honors summary visibility (no staff names), and drafts
 * Form 990 Part IX functional allocation memos through the Phil side portal.
 */
import { useMemo, useState } from 'react';
import {
  clampStencilText,
  compactSlotMoney,
  type DossierSplitModel,
  type ExpandedStencilContext,
} from '@features/widgets';
import {
  groupPayrollPeriods,
  parseEmployeeRef,
} from '../../../tabs/spending/payroll/payrollPeriodModel';
import { useFinanceCardData } from '../../financeCardData';
import { dueLabel } from './billsFace';
import { buildFunctionalAllocationDraft } from './payrollRequestsModel';
import { orgDisplayName } from './spendingQueueExpanded';
import { fmtDollars, openFinanceSidePortalDraft } from './spendingWorkbenchesModel';

type PayrollLens = 'periods' | 'staff';

export function usePayrollExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useFinanceCardData();
  const [lens, setLens] = useState<PayrollLens>('periods');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const groups = useMemo(
    () => groupPayrollPeriods(data.payrollAllocations.rows ?? []),
    [data.payrollAllocations.rows],
  );

  const periodBuckets = useMemo(() => {
    const bySpan = new Map<
      string,
      {
        id: string;
        start: string;
        end: string;
        totalGross: number;
        programPct: number;
        adminPct: number;
        fundraisingPct: number;
        staffCount: number;
        complete: boolean;
      }
    >();
    for (const g of groups) {
      const key = `${g.period_start}__${g.period_end}`;
      const existing = bySpan.get(key);
      if (!existing) {
        bySpan.set(key, {
          id: key,
          start: g.period_start,
          end: g.period_end,
          totalGross: g.totalGross,
          programPct: g.byFunction.program,
          adminPct: g.byFunction.management,
          fundraisingPct: g.byFunction.fundraising,
          staffCount: g.employee_ref ? 1 : 0,
          complete: g.isComplete,
        });
      } else {
        const nextGross = existing.totalGross + g.totalGross;
        const w1 = existing.totalGross;
        const w2 = g.totalGross;
        const denom = Math.max(1, nextGross);
        existing.totalGross = Math.round(nextGross * 100) / 100;
        existing.programPct = Math.round(
          (existing.programPct * w1 + g.byFunction.program * w2) / denom,
        );
        existing.adminPct = Math.round(
          (existing.adminPct * w1 + g.byFunction.management * w2) / denom,
        );
        existing.fundraisingPct = Math.round(
          (existing.fundraisingPct * w1 + g.byFunction.fundraising * w2) / denom,
        );
        existing.staffCount += g.employee_ref ? 1 : 0;
        existing.complete = existing.complete && g.isComplete;
      }
    }
    return [...bySpan.values()];
  }, [groups]);

  const staffGroups = useMemo(
    () => groups.filter((g) => Boolean(g.employee_ref)).sort((a, b) => b.totalGross - a.totalGross),
    [groups],
  );

  if (data.payrollAllocations.status === 'loading') {
    return {
      loading: true,
      listTitle: 'Pay periods',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Loading pay periods.',
    };
  }
  if (data.payrollAllocations.status === 'error') {
    return {
      error: 'Pay periods could not be loaded.',
      listTitle: 'Pay periods',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Pay periods could not be loaded.',
    };
  }

  const summary = ctx.visibility === 'summary';
  const effectiveLens: PayrollLens = summary ? 'periods' : lens;

  const items: DossierSplitModel['items'] =
    effectiveLens === 'staff' && staffGroups.length > 0
      ? staffGroups.map((g, idx) => {
          const parsed = parseEmployeeRef(g.employee_ref);
          const id = `staff-${idx}-${g.period_start}`;
          return {
            id,
            title: clampStencilText(parsed.displayName ?? 'Staff member', 'rowTitle'),
            sub: clampStencilText(
              parsed.roleLabel ?? `${Math.round(g.byFunction.program)}% program`,
              'rowTitle',
            ),
            badge: compactSlotMoney(g.totalGross, 'pill'),
          };
        })
      : periodBuckets.map((p) => ({
          id: p.id,
          title: clampStencilText(
            `${dueLabel(p.start, 'short')} to ${dueLabel(p.end, 'short')}`,
            'rowTitle',
          ),
          sub: clampStencilText(
            `${Math.round(p.programPct)}% program · ${p.complete ? '100% verified' : 'Needs split'}`,
            'rowTitle',
          ),
          badge: compactSlotMoney(p.totalGross, 'pill'),
        }));

  const activeId = items.some((i) => i.id === selectedId) ? selectedId : (items[0]?.id ?? null);
  const latest = periodBuckets[0];

  let detail: DossierSplitModel['detail'] = null;
  if (activeId) {
    if (effectiveLens === 'staff' && staffGroups.length > 0) {
      const idx = items.findIndex((i) => i.id === activeId);
      const g = staffGroups[Math.max(0, idx)];
      if (g) {
        const parsed = parseEmployeeRef(g.employee_ref);
        detail = {
          eyebrow: clampStencilText(
            `${dueLabel(g.period_start, 'short')} to ${dueLabel(g.period_end, 'short')}`,
            'eyebrow',
          ),
          title: clampStencilText(parsed.displayName ?? 'Staff member', 'rowTitle'),
          subtitle: clampStencilText(
            parsed.roleLabel ?? 'Recorded payroll allocation',
            'calloutNote',
          ),
          pairs: [
            { label: 'Gross pay', value: fmtDollars(g.totalGross) },
            { label: 'Program Services', value: `${Math.round(g.byFunction.program)}%` },
            { label: 'Management & General', value: `${Math.round(g.byFunction.management)}%` },
            { label: 'Fundraising', value: `${Math.round(g.byFunction.fundraising)}%` },
            {
              label: 'Allocation status',
              value: g.isComplete ? 'Verified 100%' : 'Incomplete split',
            },
          ],
          actions: [
            { id: 'draft-memo', label: '990 Part IX note', tone: 'primary' },
            { id: 'refresh', label: 'Refresh payroll', tone: 'outline' },
          ],
        };
      }
    } else {
      const p = periodBuckets.find((b) => b.id === activeId) ?? latest;
      if (p) {
        detail = {
          eyebrow: 'Form 990 Part IX functional split',
          title: clampStencilText(
            `${dueLabel(p.start, 'short')} to ${dueLabel(p.end, 'short')}`,
            'rowTitle',
          ),
          subtitle: p.complete
            ? 'Verified 100% functional payroll allocation for this period.'
            : 'Functional allocation split does not sum to 100% yet.',
          pairs: [
            { label: 'Period gross', value: fmtDollars(p.totalGross) },
            { label: 'Program Services', value: `${Math.round(p.programPct)}%` },
            { label: 'Management & General', value: `${Math.round(p.adminPct)}%` },
            { label: 'Fundraising', value: `${Math.round(p.fundraisingPct)}%` },
            {
              label: 'Staff recorded',
              value: p.staffCount > 0 ? String(p.staffCount) : 'Period summary',
            },
          ],
          actions: summary
            ? []
            : [
                { id: 'draft-memo', label: '990 Part IX note', tone: 'primary' },
                { id: 'refresh', label: 'Refresh payroll', tone: 'outline' },
              ],
        };
      }
    }
  }

  return {
    headline: latest ? compactSlotMoney(latest.totalGross, 'header') : undefined,
    statusPill: clampStencilText(
      latest ? (latest.complete ? '100% split' : 'Split incomplete') : 'No periods',
      'chip',
    ),
    lens: summary
      ? undefined
      : {
          activeId: effectiveLens,
          chips: [
            { id: 'periods', label: 'Pay periods' },
            { id: 'staff', label: 'By staff' },
          ],
        },
    listTitle: effectiveLens === 'staff' ? 'Staff allocations' : 'Pay periods',
    items,
    selectedId: activeId,
    detail,
    zeroLine: 'No pay periods are recorded yet.',
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setLens(ev.chipId as PayrollLens);
      },
      onSelectItem: (id) => setSelectedId(id),
      onAction: (ev) => {
        if (ev.actionId === 'refresh') {
          data.payrollAllocations.retry();
          return;
        }
        if (ev.actionId === 'draft-memo' && latest && !ctx.readOnlyActor) {
          openFinanceSidePortalDraft(
            buildFunctionalAllocationDraft(
              {
                programPct: Math.round(latest.programPct),
                adminPct: Math.round(latest.adminPct),
                fundraisingPct: Math.round(latest.fundraisingPct),
              },
              latest.totalGross,
              `${latest.start} to ${latest.end}`,
              orgDisplayName(data),
            ),
            ctx.collapse,
          );
        }
      },
    },
  };
}
