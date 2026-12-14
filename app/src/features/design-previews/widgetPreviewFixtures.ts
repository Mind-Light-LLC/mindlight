/**
 * Fixture widgets for the template previews (UI standard v2, UI-WID-03): every kind in
 * every state, with the long title, long number and long org name that break layouts.
 * A widget kind is approved once, here, against the standard's rules, and then holds for
 * every org that installs it. Nothing here is shown to a nonprofit.
 */
import type { WidgetAllowance, WidgetGridState, WidgetView } from '@features/widgets';

export const PREVIEW_STATES = ['ready', 'long', 'empty', 'loading', 'error'] as const;
export type PreviewState = (typeof PREVIEW_STATES)[number];

/** The frozen clock the copy is written against, so "2 days ago" never drifts. */
export const PREVIEW_NOW = new Date('2026-10-09T16:00:00Z');

const DELIVERED_AT = '2026-10-07T13:00:00Z';

const ready: WidgetView[] = [
  {
    kind: 'task',
    installId: 'preview-never-run',
    title: 'Flag restricted funds near their date',
    source: { kind: 'mind_light' },
    level: 'suggest',
    units: 1,
    schedule: '0 6 * * 1',
    trigger: null,
    latestRun: null,
  },
  {
    kind: 'task',
    installId: 'preview-delivered',
    title: 'Thank first-time donors',
    source: { kind: 'your_team' },
    level: 'approve',
    units: 1,
    schedule: null,
    trigger: { event: 'gift.received' },
    latestRun: {
      status: 'delivered',
      finishedAt: DELIVERED_AT,
      createdAt: DELIVERED_AT,
      summary:
        '3 first-time donors gave this week. Thank-you letters are drafted for you to review.',
      citations: [
        { key: 'gifts', label: '3 gifts', navTarget: 'donors' },
        { key: 'letters', label: '3 draft letters', navTarget: null },
      ],
    },
  },
  {
    kind: 'task',
    installId: 'preview-failed',
    title: 'Reconcile last month',
    source: { kind: 'your_team' },
    level: 'approve',
    units: 4,
    schedule: '0 7 1 * *',
    trigger: null,
    latestRun: {
      status: 'failed',
      finishedAt: DELIVERED_AT,
      createdAt: DELIVERED_AT,
      summary: null,
      citations: [],
    },
  },
  {
    kind: 'task',
    installId: 'preview-running',
    title: 'Check grant deadlines',
    source: { kind: 'other_org', orgName: 'another nonprofit' },
    level: 'auto',
    units: 1,
    schedule: null,
    trigger: { event: 'grant.deadline_approaching' },
    latestRun: {
      status: 'running',
      finishedAt: null,
      createdAt: DELIVERED_AT,
      summary: null,
      citations: [],
    },
  },
  {
    kind: 'kit',
    installId: 'preview-kit',
    title: 'Lapsed donor follow-up',
    source: { kind: 'mind_light' },
    children: [
      { key: 'board', title: 'Case board', kind: 'tool' },
      { key: 'follow-up', title: 'Follow-up task', kind: 'task' },
      { key: 'measure', title: '14-day measure', kind: 'tool' },
    ],
  },
];

const LONG_TITLE =
  'Prepare the quarterly restricted fund report for the board finance committee with every grant and program line';

const long: WidgetView[] = [
  {
    kind: 'task',
    installId: 'preview-long-title',
    title: LONG_TITLE,
    source: {
      kind: 'other_org',
      orgName: 'a community foundation serving three counties and their rural school districts',
    },
    level: 'approve',
    units: 8,
    schedule: '0 6 1 * *',
    trigger: null,
    latestRun: {
      status: 'delivered',
      finishedAt: DELIVERED_AT,
      createdAt: DELIVERED_AT,
      summary:
        'Restricted balances total $12,480,315.42 across 214 funds; 37 release conditions are due in the next 90 days and 4 need a board vote.',
      citations: [
        { key: 'funds', label: '214 restricted funds', navTarget: 'financials' },
        { key: 'conditions', label: '37 release conditions due', navTarget: 'financials' },
        { key: 'votes', label: '4 board votes', navTarget: null },
      ],
    },
  },
  {
    kind: 'kit',
    installId: 'preview-long-kit',
    title: LONG_TITLE,
    source: { kind: 'your_team' },
    children: Array.from({ length: 9 }, (_, i) => ({
      key: `child-${i}`,
      title: i % 2 ? `Quarterly review step ${i + 1}` : `Board packet section ${i + 1}`,
      kind: i % 3 ? ('task' as const) : ('tool' as const),
    })),
  },
];

/** The grid state a preview renders. Error carries a no-op retry: nothing is fetched here. */
export function previewGridState(state: PreviewState): WidgetGridState {
  if (state === 'loading') return { status: 'loading' };
  if (state === 'error') return { status: 'error', retry: () => undefined };
  if (state === 'empty') return { status: 'ready', widgets: [] };
  return { status: 'ready', widgets: state === 'long' ? long : ready };
}

export function previewAllowance(state: PreviewState): WidgetAllowance | null {
  if (state === 'loading' || state === 'error') return null;
  if (state === 'long') return { usedUnits: 1240, includedUnits: 1500, planName: 'Pro' };
  return { usedUnits: 6, includedUnits: 15, planName: 'Plus' };
}

export function parsePreviewState(raw: string | null): PreviewState {
  return (PREVIEW_STATES as readonly string[]).includes(raw ?? '')
    ? (raw as PreviewState)
    : 'ready';
}
