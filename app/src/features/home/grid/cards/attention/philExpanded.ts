/**
 * Pure expanded model builder for "What Phil ran" (`phil`, `graph-explorer`, shape `wide`).
 * Renders stacked bars of Phil runs by day or by workspace across Needs OK, Running, and
 * Completed buckets, with interactive lens filters, drill-down metrics, and honest empty states.
 */
import { workspaceLabelForTab, type AgentTaskRecord } from '@features/agent-tasks';
import {
  clampStencilText,
  type ExpandedAction,
  type ExpandedGraph,
  type ExpandedMetric,
  type ExpandedStencilHandlers,
  type GraphExplorerModel,
} from '@features/widgets';
import type { HomePageData } from '../../data/HomePageDataProvider';

export type PhilLens = 'all' | 'approvals' | 'running' | 'recent';
export type PhilGroupView = 'day' | 'workspace';

export interface PhilRunEntry {
  readonly run: AgentTaskRecord;
  readonly bucket: Exclude<PhilLens, 'all'>;
}

export interface PhilExpandedInput {
  readonly data: HomePageData;
  readonly visibility: 'full' | 'summary';
  readonly lens: PhilLens;
  readonly groupView: PhilGroupView;
  readonly receipt: string | null;
  readonly handlers: ExpandedStencilHandlers;
}

const MAX_BAR_SLOTS = 7; // 7 day or workspace columns fit the wide graph-explorer axis cleanly
const CHANNELS = ['Needs OK', 'Running', 'Completed'] as const;
const ZERO_EMPTY = 'Nothing has run in this view yet.';
const ZERO_SUMMARY = 'Totals only. Open Phil from a full-access role to inspect individual runs.';

export function statusTextForPhilRun(run: AgentTaskRecord): string {
  if (run.status === 'running') return 'Running';
  if (run.status === 'needs_approval') return 'Needs OK';
  if (run.resolution === 'failed' || run.status === 'failed') return 'Failed';
  return 'Done';
}

export function buildPhilRunOutputBody(run: AgentTaskRecord, wsLabel: string): string {
  const status = statusTextForPhilRun(run);
  const when = run.resolvedAt ?? run.updatedAt ?? run.createdAt ?? 'Recent';
  const detail =
    run.failureNote?.trim() ||
    run.description?.trim() ||
    'Recorded in the organization Phil ledger without additional narrative text.';
  return [
    `Phil Run Output · ${run.title}`,
    `Workspace: ${wsLabel} · Status: ${status} · Recorded: ${when}`,
    '',
    detail,
  ].join('\n');
}

export function collectPhilRunEntries(data: HomePageData): PhilRunEntry[] {
  return [
    ...data.ledger.approvals.map((run) => ({ run, bucket: 'approvals' as const })),
    ...data.ledger.running.map((run) => ({ run, bucket: 'running' as const })),
    ...data.ledger.recent.map((run) => ({ run, bucket: 'recent' as const })),
  ];
}

export function filterPhilRunEntries(
  entries: readonly PhilRunEntry[],
  lens: PhilLens,
): PhilRunEntry[] {
  if (lens === 'all') return [...entries];
  return entries.filter((entry) => entry.bucket === lens);
}

function isoDayOf(run: AgentTaskRecord): string {
  const raw = run.resolvedAt ?? run.updatedAt ?? run.createdAt ?? '';
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  return match ? match[1] : 'Recent';
}

function shortDayLabel(isoDay: string): string {
  if (isoDay === 'Recent') return 'Recent';
  const parts = isoDay.split('-');
  if (parts.length !== 3) return isoDay;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function buildStackedBars(
  entries: readonly PhilRunEntry[],
  groupView: PhilGroupView,
  summary: boolean,
): ExpandedGraph | null {
  if (entries.length === 0) return null;

  if (summary) {
    const counts = [0, 0, 0];
    for (const entry of entries) {
      if (entry.bucket === 'approvals') counts[0] += 1;
      else if (entry.bucket === 'running') counts[1] += 1;
      else counts[2] += 1;
    }
    return {
      kind: 'bars',
      data: {
        cols: [counts],
        slots: 1,
        ax: ['All runs'],
        channels: CHANNELS,
        totals: true,
      },
      channels: CHANNELS,
    };
  }

  const buckets = new Map<
    string,
    { label: string; sortKey: string; counts: [number, number, number] }
  >();
  for (const entry of entries) {
    const key =
      groupView === 'day' ? isoDayOf(entry.run) : workspaceLabelForTab(entry.run.workspaceTabId);
    const label = groupView === 'day' ? shortDayLabel(key) : clampStencilText(key, 'chip');
    const current = buckets.get(key) ?? { label, sortKey: key, counts: [0, 0, 0] };
    if (entry.bucket === 'approvals') current.counts[0] += 1;
    else if (entry.bucket === 'running') current.counts[1] += 1;
    else current.counts[2] += 1;
    buckets.set(key, current);
  }

  const ordered = [...buckets.values()].sort((a, b) => {
    if (groupView === 'day') return a.sortKey.localeCompare(b.sortKey);
    const sumA = a.counts[0] + a.counts[1] + a.counts[2];
    const sumB = b.counts[0] + b.counts[1] + b.counts[2];
    return sumB - sumA || a.label.localeCompare(b.label);
  });

  const sliced =
    groupView === 'day'
      ? ordered.slice(Math.max(0, ordered.length - MAX_BAR_SLOTS))
      : ordered.slice(0, MAX_BAR_SLOTS);

  return {
    kind: 'bars',
    data: {
      cols: sliced.map((b) => b.counts),
      slots: sliced.length,
      ax: sliced.map((b) => b.label),
      channels: CHANNELS,
      totals: true,
    },
    channels: CHANNELS,
  };
}

export function buildPhilExpandedModel(input: PhilExpandedInput): GraphExplorerModel {
  const { data, visibility, lens, groupView, receipt, handlers } = input;
  const summary = visibility === 'summary';
  const isLoading = data.reads.ledger.state === 'loading';
  const error =
    data.reads.ledger.state === 'failed'
      ? (data.reads.ledger.error ?? "Could not read Phil's work.")
      : undefined;

  const allRuns = collectPhilRunEntries(data);
  const visible = summary ? [] : filterPhilRunEntries(allRuns, lens);
  const latest = visible[0] ?? null;

  const headerActions: ExpandedAction[] = [
    { id: 'open-waiting', label: 'Waiting on you', tone: 'outline' },
    ...(!summary && latest
      ? [{ id: 'open-latest', label: 'Open latest output', tone: 'primary' as const }]
      : []),
    ...(!summary && data.viewer.canApprove
      ? [{ id: 'pin-template', label: 'Pin standing card', tone: 'quiet' as const }]
      : []),
  ];

  const statusPill =
    receipt ??
    (data.ledger.running.length > 0
      ? `${data.ledger.running.length} running`
      : data.ledger.approvals.length > 0
        ? `${data.ledger.approvals.length} waiting`
        : 'Standing by');

  if (isLoading || error) {
    return {
      loading: isLoading,
      error,
      headline: `${allRuns.length} ${allRuns.length === 1 ? 'run' : 'runs'}`,
      statusPill,
      headerActions,
      handlers,
      graph: null,
      callout: { eyebrow: 'Phil activity', value: '0', note: error ?? 'Reading Phil ledger.' },
      metrics: [],
      zeroLine: summary ? ZERO_SUMMARY : ZERO_EMPTY,
    };
  }

  const graph = summary
    ? buildStackedBars(allRuns, groupView, true)
    : buildStackedBars(visible, groupView, false);

  const metrics: ExpandedMetric[] =
    allRuns.length === 0 || (!summary && visible.length === 0)
      ? []
      : [
          { label: 'Running', value: String(data.ledger.running.length) },
          { label: 'Needs OK', value: String(data.ledger.approvals.length) },
          { label: 'Completed', value: String(data.ledger.recent.length) },
          ...(!summary && latest
            ? [
                {
                  label: 'Latest run',
                  value: clampStencilText(latest.run.title, 'chip'),
                  delta: statusTextForPhilRun(latest.run),
                },
              ]
            : []),
        ];

  const callout = summary
    ? {
        eyebrow: 'Totals only',
        value: `${allRuns.length} ${allRuns.length === 1 ? 'run' : 'runs'}`,
        note: clampStencilText(ZERO_SUMMARY, 'calloutNote'),
      }
    : latest
      ? {
          eyebrow: clampStencilText(
            `${workspaceLabelForTab(latest.run.workspaceTabId)} · ${statusTextForPhilRun(latest.run)}`,
            'eyebrow',
          ),
          value: clampStencilText(latest.run.title, 'rowTitle'),
          note: clampStencilText(
            receipt ??
              (latest.run.failureNote?.trim() ||
                latest.run.description?.trim() ||
                `${visible.length} ${visible.length === 1 ? 'run' : 'runs'} in this view.`),
            'calloutNote',
          ),
        }
      : {
          eyebrow: 'Phil activity',
          value: '0 runs',
          note: ZERO_EMPTY,
        };

  return {
    headline: `${allRuns.length} ${allRuns.length === 1 ? 'run' : 'runs'}`,
    statusPill: clampStencilText(statusPill, 'chip'),
    lens: summary
      ? undefined
      : {
          activeId: lens,
          chips: [
            { id: 'all', label: 'All runs' },
            { id: 'approvals', label: 'Needs OK' },
            { id: 'running', label: 'Running' },
            { id: 'recent', label: 'Completed' },
          ],
        },
    views: summary
      ? undefined
      : {
          activeId: groupView,
          chips: [
            { id: 'day', label: 'By day' },
            { id: 'workspace', label: 'By workspace' },
          ],
        },
    headerActions,
    graph,
    callout,
    metrics,
    handlers,
    zeroLine: summary ? ZERO_SUMMARY : ZERO_EMPTY,
  };
}
