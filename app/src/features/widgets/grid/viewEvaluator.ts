/**
 * Deterministic evaluator turning workspace records and a custom view descriptor
 * into chart-ready models across all 9 v8 marks (`gantt`, `bars`, `rings`, `sankey`,
 * `funnel`, `battery`, `area`, `meters`, `table`).
 *
 * Grounded footer names Phil and the workspace record source only, never model IDs.
 */
import { VIEW_DATASET_CATALOG } from '@lib/viewSpec';
import {
  WIDGET_TRIGGER_EVENTS,
  type TaskDescriptorV1,
  type WidgetTab,
  type WidgetTrigger,
} from '@lib/widgetDescriptorV1';
import type { CardVisibility } from './cardVisibility';
import type { CardGroup } from './gridTypes';
import type { V8BarData } from './v8Charts';
import { eventRsvpHeadline } from './viewEventsDataset';
import type {
  EvaluatedViewExtras,
  V8DonutPaceRow,
  V8LegendItem,
  V8MeterPace,
  V8TableModel,
} from './viewFaceModel';
import {
  aggregateByGroup,
  compactMoney,
  normalizeRows,
  type ViewDatasetKind,
  type ViewRenderDescriptor,
  type WorkspaceViewDataSnapshot,
} from './viewNormalize';

export interface GanttLaneDatum {
  id: string;
  label: string;
  sublabel: string;
  startPct: number;
  widthPct: number;
  tone: 's1' | 's2' | 's3' | 's4';
  amountLabel: string;
  warn?: boolean;
}

export type EvaluatedMarkModel =
  | {
      mark: 'gantt';
      lanes: readonly GanttLaneDatum[];
      axis: readonly [string, string, string];
      todayPct?: number;
    }
  | {
      mark: 'bars';
      bars: V8BarData & { legend?: readonly V8LegendItem[] };
      legend?: readonly V8LegendItem[];
    }
  | {
      mark: 'rings';
      rings: readonly { label: string; pct: number; valueLabel: string; ofLabel?: string }[];
      pace?: number;
      paceRow?: V8DonutPaceRow;
    }
  | { mark: 'sankey'; flows: readonly { label: string; amountLabel: string; share: number }[] }
  | {
      mark: 'funnel';
      stages: readonly { label: string; count: number; amountLabel: string; pct: number }[];
    }
  | {
      mark: 'battery';
      months: number;
      monthlyBurnLabel: string;
      exact?: boolean;
      label?: string;
    }
  | { mark: 'area'; points: readonly number[]; axis: readonly string[] }
  | {
      mark: 'meters';
      items: readonly { label: string; pct: number; valueLabel: string; valueText?: string }[];
      pace?: V8MeterPace;
    }
  | V8TableModel;

export interface EvaluatedViewModel extends EvaluatedViewExtras {
  empty: boolean;
  headlineValue: string;
  headlineSub: string;
  groundedFooter: string;
  cardGroup: CardGroup;
  markModel: EvaluatedMarkModel;
}

const TONES = ['s1', 's2', 's3', 's4'] as const;

export const datasetCardGroup = (dataset: ViewDatasetKind): CardGroup =>
  VIEW_DATASET_CATALOG[dataset].group;

export function evaluateViewDescriptor(
  descriptor: ViewRenderDescriptor,
  visibility: Exclude<CardVisibility, 'hidden'>,
  snapshot: Partial<WorkspaceViewDataSnapshot> = {},
): EvaluatedViewModel {
  const meta = VIEW_DATASET_CATALOG[descriptor.dataset];
  const groundedFooter = `Built by Phil · Grounded in ${meta.groundedLabel}`;
  const cardGroup = meta.group;
  const raw = normalizeRows(descriptor, snapshot);
  // RSVP rows are per-event totals with no person in them, so they stay per event.
  const rsvp =
    descriptor.dataset === 'event_rsvps' ? eventRsvpHeadline(snapshot.events ?? []) : null;
  const summaryOnly = !rsvp && (visibility === 'summary' || descriptor.detailLevel === 'summary');
  const items = summaryOnly ? aggregateByGroup(raw.items) : raw.items;

  if (!raw.items.length) {
    return {
      empty: true,
      headlineValue: '0 records',
      headlineSub: `No ${meta.inlineNoun} in this window yet`,
      groundedFooter,
      cardGroup,
      markModel: { mark: 'table', columns: ['Group', 'Total'], rows: [] },
    };
  }

  const total = raw.items.reduce((acc, i) => acc + i.value, 0);
  const fmt = (v: number) => (raw.isCurrency ? compactMoney(v) : `${v}`);
  const labelOf = (i: (typeof items)[number]) => (summaryOnly ? i.groupLabel : i.recordLabel);
  const ratioItems = (n: number) =>
    items.slice(0, n).map((i) => ({
      label: labelOf(i),
      pct: i.ratio,
      valueLabel: rsvp ? i.sublabel : raw.isCurrency ? compactMoney(i.value) : `${i.ratio}%`,
    }));
  const headlineValue = rsvp
    ? rsvp.value
    : descriptor.mark === 'battery'
      ? `${raw.runwayMonths.toFixed(1)} mo`
      : raw.isCurrency
        ? compactMoney(total)
        : descriptor.dataset === 'pantry_inventory'
          ? `${Math.round(total / raw.items.length)}% stocked`
          : `${total.toLocaleString('en-US')} active`;
  const headlineSub = rsvp
    ? rsvp.sub
    : summaryOnly
      ? `Summary totals across ${raw.items.length} records`
      : `Across ${raw.items.length} ${meta.inlineNoun}`;
  const out = (markModel: EvaluatedMarkModel): EvaluatedViewModel => ({
    empty: false,
    headlineValue,
    headlineSub,
    groundedFooter,
    cardGroup,
    markModel,
  });

  switch (descriptor.mark) {
    case 'gantt':
      return out({
        mark: 'gantt',
        todayPct: 38,
        axis: ['Start', 'Today', 'Horizon'],
        lanes: items.slice(0, 6).map((i, idx) => ({
          id: i.id,
          label: labelOf(i),
          sublabel: summaryOnly ? 'Stage window' : i.sublabel,
          startPct: i.startPct,
          widthPct: i.widthPct,
          tone: TONES[idx % 4] ?? 's1',
          amountLabel: fmt(i.value),
        })),
      });
    case 'bars': {
      const top = items.slice(0, 6);
      return out({
        mark: 'bars',
        bars: {
          cols: top.map((i) => [Math.max(1, i.value)]),
          slots: Math.max(top.length, 6),
          ax: top.map((i) => labelOf(i).slice(0, 10)),
          channels: [meta.shortRecordsLabel.split(' ')[0] ?? 'Records'],
        },
      });
    }
    case 'rings':
      return out({ mark: 'rings', pace: 0.68, rings: ratioItems(3) });
    case 'sankey':
    case 'funnel': {
      const grouped = aggregateByGroup(raw.items).slice(0, 4);
      if (descriptor.mark === 'sankey') {
        const denom = Math.max(1, total);
        return out({
          mark: 'sankey',
          flows: grouped.map((g) => ({
            label: g.groupLabel,
            amountLabel: fmt(g.value),
            share: Math.max(0.08, g.value / denom),
          })),
        });
      }
      const maxVal = Math.max(...grouped.map((g) => g.value), 1);
      return out({
        mark: 'funnel',
        stages: grouped.map((g) => ({
          label: g.groupLabel,
          count: raw.items.filter((r) => r.groupLabel === g.groupLabel).length,
          amountLabel: fmt(g.value),
          pct: Math.max(18, Math.round((g.value / maxVal) * 100)),
        })),
      });
    }
    case 'battery':
      return out({
        mark: 'battery',
        months: raw.runwayMonths || 6,
        monthlyBurnLabel: `${compactMoney(raw.burnMonthly)} / mo`,
      });
    case 'area':
      return out({
        mark: 'area',
        points: items.map((i) => i.value),
        axis: items.map((i) => labelOf(i).slice(0, 6)),
      });
    case 'meters':
      return out({ mark: 'meters', items: ratioItems(5) });
    default:
      return out({
        mark: 'table',
        columns: summaryOnly ? ['Group', 'Total'] : ['Record', 'Group', 'Value'],
        rows: items.slice(0, 6).map((i) => ({
          id: i.id,
          cells: summaryOnly
            ? [i.groupLabel, fmt(i.value)]
            : [i.recordLabel, i.groupLabel, fmt(i.value)],
        })),
      });
  }
}

export type TaskDraftVerificationResult = {
  readonly ok: boolean;
  readonly recordCount: number;
  readonly message: string;
};
type CompiledCustomViewResult =
  | { readonly ok: true; readonly verificationLabel: string }
  | { readonly ok: false; readonly errorMessage: string };

const CRON_RE = /^[0-9*/,-]+( [0-9*/,-]+){4}$/;
const isObj = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

export function compileCustomView(
  descriptor: ViewRenderDescriptor,
  visibility: Exclude<CardVisibility, 'hidden'>,
  snapshot: Partial<WorkspaceViewDataSnapshot> = {},
): CompiledCustomViewResult {
  try {
    const n = normalizeRows(descriptor, snapshot).items.length;
    const ev = evaluateViewDescriptor(descriptor, visibility, snapshot);
    const badBars = ev.markModel.mark === 'bars' && !ev.markModel.bars.cols.length;
    const badTbl = ev.markModel.mark === 'table' && !ev.markModel.columns.length;
    if (!ev.empty && (badBars || badTbl))
      return {
        ok: false,
        errorMessage: 'The compiled view output was incomplete. Try rephrasing your request.',
      };
    return {
      ok: true,
      verificationLabel:
        n === 0
          ? 'Verified view layout (0 matching records yet)'
          : `Verified with ${n} ${n === 1 ? 'record' : 'records'}`,
    };
  } catch {
    return { ok: false, errorMessage: 'Could not compile workspace records for this view card.' };
  }
}

export function isValidTaskTrigger(v: unknown): v is WidgetTrigger {
  if (!isObj(v) || Object.keys(v).length !== 1) return false;
  if (typeof v.event === 'string')
    return (WIDGET_TRIGGER_EVENTS as readonly string[]).includes(v.event);
  return (
    typeof v.schedule === 'string' && v.schedule.length <= 120 && CRON_RE.test(v.schedule.trim())
  );
}

export function isTaskDescriptorV1(v: unknown): v is TaskDescriptorV1 {
  if (!isObj(v) || v.version !== 1 || v.kind !== 'task') return false;
  const okStr = ['title', 'summary', 'tab'].every(
    (k) => typeof v[k] === 'string' && String(v[k]).trim(),
  );
  const okArr = ['reads', 'actions', 'forbids'].every((k) => Array.isArray(v[k]));
  return (
    okStr &&
    okArr &&
    String(v.title).trim().length >= 3 &&
    (v.actions as unknown[]).length > 0 &&
    isValidTaskTrigger(v.trigger) &&
    (v.defaultLevel === 'suggest' || v.defaultLevel === 'approve') &&
    (v.units === 1 || v.units === 4)
  );
}

export function taskDatasetForDescriptor(
  d: Pick<TaskDescriptorV1, 'tab' | 'reads' | 'actions'> | null | undefined,
  fallback: WidgetTab,
): ViewDatasetKind {
  const tab = d?.tab ?? fallback,
    txt = d ? [...d.reads, ...d.actions].join(' ').toLowerCase() : '';
  if (/\bdisbursement|proof_locked\b/.test(txt)) return 'proof_locked_disbursements';
  if (/\bpayroll|salaries|bank_account\b/.test(txt)) return 'payroll_and_accounts';
  if (/\bcase|caseload|intake\b/.test(txt)) return 'cases_caseload';
  if (tab === 'verification' || /\bverification|eligibility|income_band\b/.test(txt))
    return 'eligibility_verifications';
  if (tab === 'donors' || /\bdonor|donation\b/.test(txt)) return 'donations_ledger';
  if (tab === 'financials' || /\bfinanc|transaction|fund\b/.test(txt)) return 'finance_cash_flow';
  return tab === 'programs' || /\bprogram\b/.test(txt) ? 'programs_enrollment' : 'grants_portfolio';
}

export function verifyCustomTaskDraft(
  d: TaskDescriptorV1,
  snapshot: Partial<WorkspaceViewDataSnapshot>,
): TaskDraftVerificationResult {
  if (!d.actions.length)
    return { ok: false, recordCount: 0, message: 'Task has no governed actions to run.' };
  if (!isValidTaskTrigger(d.trigger))
    return { ok: false, recordCount: 0, message: 'Task trigger is missing or invalid.' };
  const ds = taskDatasetForDescriptor(d, d.tab);
  const count = ds.startsWith('grant')
    ? (snapshot.grants?.length ?? 0)
    : ds.startsWith('don')
      ? (snapshot.donations?.length ?? 0)
      : ds.startsWith('pro') || ds.startsWith('pan')
        ? (snapshot.programs?.length ?? 0)
        : (snapshot.financeMonths?.length ?? 0);
  return {
    ok: true,
    recordCount: count,
    message:
      count > 0
        ? `Output check passed: ${count} ${count === 1 ? 'record' : 'records'} ready for this task.`
        : 'Output check passed: task actions and trigger verified (0 records yet).',
  };
}
