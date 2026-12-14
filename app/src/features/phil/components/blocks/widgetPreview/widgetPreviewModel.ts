/**
 * The widget preview client block (thread 7, "add a card to my workspace"): the
 * pure half. It reads a staged `stage_widget_create` action off an answer's
 * `taskActions`, and it finds the approval row the server bridged for that
 * same action. Nothing here loads data or writes; the block does that.
 *
 * Product facts only (no model facts): which workspace the card lands on is the
 * staged draft's `tab`, the only place offered (open decision #11 default), and
 * adding it is the existing staged-widget approval (T17), unchanged.
 *
 * Kept free of `@features/widgets` imports, because the answer slot reads it on
 * every reply; the face and the live numbers load lazily with the block.
 */
import type { TaskActionV1 } from '../../../lam';
import type { PhilV3Card } from '@/types/philV3Envelope';
import {
  WIDGET_VIEW_DATASETS,
  WIDGET_VIEW_MARKS,
  type WidgetViewDataset,
  type WidgetViewMark,
} from '@lib/widgetDescriptorV1';

export const WIDGET_CREATE_TARGET = 'stage_widget_create' as const;

/** The parts of a staged view descriptor the preview draws. */
export interface WidgetPreviewView {
  title: string;
  mark: WidgetViewMark;
  dataset: WidgetViewDataset;
  detailLevel: 'summary' | 'records';
  span: 'standard' | 'wide';
  summary?: string;
}

/** What the preview shows, read from the staged draft. */
export interface WidgetPreviewDraft {
  name: string;
  summary: string;
  /** The workspace the card lands on: the one the person asked about. */
  tab: string;
  /** Goal, chart, figure or table; null when the draft names no face. */
  face: string | null;
  /** Null for a tool or task widget, or a view the server could not parse. */
  view: WidgetPreviewView | null;
  /** The staged args verbatim, to find the bridged approval row. */
  args: Record<string, unknown>;
}

/** The client block the answer slot hands the registry. Never arrives over the wire. */
export interface PhilWidgetPreviewClientBlock {
  kind: 'widget_preview';
  draft: WidgetPreviewDraft;
  nonprofitId: string;
  conversationId: string | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function readView(raw: unknown, name: string, summary: string): WidgetPreviewView | null {
  if (!isRecord(raw) || raw.kind !== 'view') return null;
  const mark = str(raw.mark);
  const dataset = str(raw.dataset);
  if (!(WIDGET_VIEW_MARKS as readonly string[]).includes(mark)) return null;
  if (!(WIDGET_VIEW_DATASETS as readonly string[]).includes(dataset)) return null;
  const viewSummary = str(raw.summary) || summary;
  return {
    title: str(raw.title) || name,
    mark: mark as WidgetViewMark,
    dataset: dataset as WidgetViewDataset,
    detailLevel: raw.detailLevel === 'records' ? 'records' : 'summary',
    span: raw.span === 'wide' ? 'wide' : 'standard',
    ...(viewSummary ? { summary: viewSummary } : {}),
  };
}

/** The staged widget action on an answer, when there is exactly one to preview. */
export function findStagedWidgetAction(taskActions: unknown): TaskActionV1 | null {
  if (!Array.isArray(taskActions)) return null;
  const staged = taskActions.filter(
    (a): a is TaskActionV1 =>
      isRecord(a) &&
      a.actionKind === 'assistant_action' &&
      str(a.target) === WIDGET_CREATE_TARGET &&
      a.risk === 'commits_on_approve' &&
      isRecord(a.args),
  );
  return staged.length === 1 ? (staged[0] ?? null) : null;
}

/** Reads the draft a preview shows. Null when the action carries no usable name or place. */
export function readWidgetPreviewDraft(action: TaskActionV1): WidgetPreviewDraft | null {
  const args = isRecord(action.args) ? action.args : null;
  if (!args) return null;
  const name = str(args.name);
  const tab = str(args.tab).toLowerCase();
  if (!name || !tab) return null;
  const summary = str(args.summary);
  return {
    name,
    summary,
    tab,
    face: str(args.face).toLowerCase() || null,
    view: readView(args.descriptor, name, summary),
    args,
  };
}

/** Builds the client block for an answer, or null when it staged no single widget. */
export function widgetPreviewBlockFor(
  taskActions: unknown,
  nonprofitId: string,
  conversationId: string | null,
): PhilWidgetPreviewClientBlock | null {
  const action = findStagedWidgetAction(taskActions);
  const draft = action ? readWidgetPreviewDraft(action) : null;
  if (!draft || !nonprofitId) return null;
  return { kind: 'widget_preview', draft, nonprofitId, conversationId };
}

/** True for a projected card whose only actions are the staged widget the preview replaces. */
export function isStagedWidgetCard(card: PhilV3Card): boolean {
  const actions = Array.isArray(card.actions) ? card.actions : [];
  return actions.length > 0 && actions.every((a) => str(a?.target) === WIDGET_CREATE_TARGET);
}

const TAB_LABELS: Readonly<Record<string, string>> = {
  financials: 'Finances',
  phil: 'Phil',
  'discovery-map': 'Discovery Map',
};

/** The workspace name a person reads: "events" becomes "Events". */
export function workspaceLabel(tab: string): string {
  const key = tab.trim().toLowerCase();
  if (TAB_LABELS[key]) return TAB_LABELS[key];
  return key.length > 0 ? key[0].toUpperCase() + key.slice(1) : 'this workspace';
}

const FACE_LABELS: Readonly<Record<string, string>> = {
  goal: 'Goal',
  chart: 'Chart',
  figure: 'Figure',
  table: 'Table',
};

/** The face a person reads, or null when the draft names none. */
export function faceLabel(face: string | null): string | null {
  return face ? (FACE_LABELS[face] ?? null) : null;
}

/** Stable JSON with sorted keys, matching how the server keys a staged proposal. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const pairs = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
  pairs.sort(([a], [b]) => a.localeCompare(b));
  return `{${pairs.map(([k, x]) => `${JSON.stringify(k)}:${canonicalJson(x)}`).join(',')}}`;
}

/** The fields of a `phil_work_items` row the preview needs. */
export interface StagedWidgetRow {
  id: string;
  status: string;
}

/**
 * The approval row the server bridged for this exact staged draft: same
 * capability, and the staged args byte-equal once keys are sorted. The newest
 * match wins (rows arrive newest first). Null when none matches.
 */
export function matchStagedWidgetRow(
  rows: unknown,
  args: Record<string, unknown>,
): StagedWidgetRow | null {
  if (!Array.isArray(rows)) return null;
  const want = canonicalJson(args);
  for (const row of rows) {
    if (!isRecord(row) || str(row.capability_key) !== WIDGET_CREATE_TARGET) continue;
    const draftAction = isRecord(row.draft_action) ? row.draft_action : null;
    const taskAction =
      draftAction && isRecord(draftAction.taskAction) ? draftAction.taskAction : null;
    if (!taskAction || canonicalJson(taskAction.args) !== want) continue;
    const id = str(row.id);
    if (id) return { id, status: str(row.status) };
  }
  return null;
}

/** Where the Add button stands for one preview. */
export type WidgetAddState =
  | { phase: 'finding' }
  | { phase: 'ready'; workItemId: string }
  | { phase: 'adding'; workItemId: string }
  | { phase: 'added'; note: string }
  | { phase: 'closed'; note: string }
  | { phase: 'refused'; workItemId: string; note: string }
  | { phase: 'missing'; note: string };

const DECIDED_NOTES: Readonly<Record<string, string>> = {
  executed: 'This card is already on your page.',
  rejected: 'This card was declined.',
  cancelled: 'This card was cancelled.',
  expired: 'This draft expired. Ask Phil for the card again.',
  executing: 'This card is being added now.',
  failed: 'The last try did not finish. Open it in Tasks to try again.',
};

/** The Add state for a found (or missing) approval row. */
export function addStateForRow(row: StagedWidgetRow | null): WidgetAddState {
  if (!row) {
    return {
      phase: 'missing',
      note: 'This draft is not in your approvals yet. Check Tasks, or ask Phil again.',
    };
  }
  if (row.status === 'pending_approval' || row.status === 'approved') {
    return { phase: 'ready', workItemId: row.id };
  }
  if (row.status === 'executed') return { phase: 'added', note: DECIDED_NOTES.executed };
  return {
    phase: 'closed',
    note: DECIDED_NOTES[row.status] ?? 'This draft has already been decided.',
  };
}
