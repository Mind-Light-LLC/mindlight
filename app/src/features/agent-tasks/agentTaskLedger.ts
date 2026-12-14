import type { PhilJobRow, PhilWorkItemRow } from '@api';
import { parseWorkItemDomainReview } from './reviewApps/reviewAppModel';
import { parseTaskProposer } from './taskProposer';
import { workspaceLabelForTab } from './types';
import type {
  AgentKineticEmotion,
  AgentTaskGroups,
  AgentTaskRecord,
  AgentTaskResolution,
  AgentTaskStatus,
} from './types';
import { parseStagedFields } from './stagedFields';

/**
 * Pure mappers from durable rows (`phil_work_items`, `phil_jobs`) to ledger
 * records. Every function here fails closed: an unknown status or malformed
 * row maps to null (excluded), never to a fabricated record.
 *
 * Dedupe note: the two sources have no cross-reference in the schema
 * (`phil_work_items.task_id` points at `phil_tasks`, which is not a ledger
 * source), so a work item and a job are always distinct actions and no
 * cross-source dedupe is needed. If a linking column ever appears, dedupe
 * here, keyed on it, before the sort.
 */

const WORK_ITEM_STATUS_MAP: Record<
  string,
  { status: AgentTaskStatus; resolution: AgentTaskResolution }
> = {
  pending_approval: { status: 'needs_approval', resolution: null },
  approved: { status: 'running', resolution: null },
  executing: { status: 'running', resolution: null },
  executed: { status: 'done', resolution: 'executed' },
  // A human decision is not an agent failure: rejected/cancelled group as done.
  rejected: { status: 'done', resolution: 'rejected' },
  cancelled: { status: 'done', resolution: 'cancelled' },
};

const JOB_STATUS_MAP: Record<string, { status: AgentTaskStatus; resolution: AgentTaskResolution }> =
  {
    pending: { status: 'running', resolution: null },
    processing: { status: 'running', resolution: null },
    completed: { status: 'done', resolution: 'completed' },
    failed: { status: 'failed', resolution: 'failed' },
  };

const KNOWN_TABS = new Set(['grants', 'donors', 'programs', 'financials', 'campaigns', 'phil']);

/** Closed keyword map; first hit wins. Order matters (grant before program etc. is irrelevant here because keys are disjoint). */
const TAB_KEYWORDS: ReadonlyArray<readonly [string, string]> = [
  ['grant', 'grants'],
  ['loi', 'grants'],
  ['nofo', 'grants'],
  ['donor', 'donors'],
  ['stewardship', 'donors'],
  ['outreach', 'donors'],
  ['appeal', 'donors'],
  ['thank', 'donors'],
  ['program', 'programs'],
  ['case', 'programs'],
  ['eligib', 'programs'],
  ['verif', 'programs'],
  ['expense', 'financials'],
  ['disburse', 'financials'],
  ['assistance', 'financials'],
  ['financ', 'financials'],
  ['transaction', 'financials'],
  ['budget', 'financials'],
  ['invoice', 'financials'],
  ['campaign', 'campaigns'],
];

/** Resolve the acting workspace tab from whatever keys the row carries; `phil` fallback. */
export function resolveWorkspaceTab(...keys: ReadonlyArray<string | null | undefined>): string {
  for (const key of keys) {
    if (!key) continue;
    const normalized = key.trim().toLowerCase();
    if (KNOWN_TABS.has(normalized)) return normalized;
  }
  for (const key of keys) {
    if (!key) continue;
    const normalized = key.trim().toLowerCase();
    for (const [keyword, tab] of TAB_KEYWORDS) {
      if (normalized.includes(keyword)) return tab;
    }
  }
  return 'phil';
}

/** "grant_discovery_scan" -> "Grant discovery scan"; empty input -> "Phil job". */
export function humanizeJobType(jobType: string | null | undefined): string {
  const words = (jobType ?? '')
    .trim()
    .toLowerCase()
    .split(/[_\-\s]+/)
    .filter(Boolean);
  if (words.length === 0) return 'Phil job';
  const sentence = words.join(' ');
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

function extractJobFailureNote(result: PhilJobRow['result']): string | null {
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    const note = (result as Record<string, unknown>).error;
    if (typeof note === 'string' && note.trim()) return note.trim();
  }
  return null;
}

export function deriveWorkItemKinetic(row: PhilWorkItemRow): {
  currentStep: string | null;
  kineticEmotion: AgentKineticEmotion;
} {
  switch (row.status) {
    case 'pending_approval':
      return { currentStep: 'Awaiting your approval', kineticEmotion: 'nodding' };
    case 'approved':
      return { currentStep: 'Queued for execution', kineticEmotion: 'excited' };
    case 'executing':
      return { currentStep: 'Executing approved action', kineticEmotion: 'excited' };
    case 'executed':
      return { currentStep: 'Action completed successfully', kineticEmotion: 'blooming' };
    case 'rejected':
      return { currentStep: 'Declined by operator', kineticEmotion: 'idle' };
    case 'cancelled':
      return { currentStep: 'Cancelled', kineticEmotion: 'idle' };
    default:
      return { currentStep: null, kineticEmotion: 'idle' };
  }
}

export function deriveJobKinetic(row: PhilJobRow): {
  currentStep: string | null;
  kineticEmotion: AgentKineticEmotion;
} {
  switch (row.status) {
    case 'pending':
      return { currentStep: 'Starting agent process...', kineticEmotion: 'excited' };
    case 'processing': {
      const type = (row.job_type || '').toLowerCase();
      if (
        type.includes('scan') ||
        type.includes('sync') ||
        type.includes('search') ||
        type.includes('match')
      ) {
        return { currentStep: 'Scanning and indexing records...', kineticEmotion: 'spinning' };
      }
      return { currentStep: 'Processing task steps...', kineticEmotion: 'excited' };
    }
    case 'completed':
      return { currentStep: 'Job finished successfully', kineticEmotion: 'blooming' };
    case 'failed':
      return { currentStep: 'Encountered an issue', kineticEmotion: 'wobbling' };
    default:
      return { currentStep: null, kineticEmotion: 'idle' };
  }
}

/**
 * Whether a work item's stored draft can still be executed.
 *
 * Injected rather than imported so this module stays pure and the ONE authority
 * on executability stays `assistantActions.canExecuteWorkItemDraft`, which is
 * the same resolver the execute path uses. A private copy of that logic here is
 * how the two halves drifted apart in the first place.
 */
export type DraftExecutableCheck = (row: PhilWorkItemRow) => boolean;

/** A bigint arrives from PostgREST as a number or a numeric string; anything else is unknown. */
export function parseClock(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === 'string' && /^\d{1,15}$/.test(value)) return Number(value);
  return null;
}

/**
 * "n changes since Phil proposed this": the org clock at load minus the
 * proposal's observed clock. Clocks are one per event, so the difference is the
 * count (an aborted transaction can leave a gap, which only ever over-counts by
 * one, the honest direction). Never negative; null when either side is unknown.
 */
export function changesSinceProposal(
  orgClock: number | null | undefined,
  observedClock: number | null,
): number | null {
  if (typeof orgClock !== 'number' || observedClock === null) return null;
  return Math.max(0, orgClock - observedClock);
}

export function mapWorkItemRow(
  row: PhilWorkItemRow,
  viewerCanApprove: boolean,
  canExecuteDraft: DraftExecutableCheck,
  orgClock: number | null = null,
): AgentTaskRecord | null {
  const mapped = WORK_ITEM_STATUS_MAP[row.status];
  if (!mapped || !row.id) return null;
  // Read defensively: the generated row type predates the column
  // (20260911230625), and a row written before it carries NULL.
  const observedClock = parseClock((row as { observed_clock?: unknown }).observed_clock);
  const pending = mapped.status === 'needs_approval';
  // Only asked for rows that can still be acted on; a resolved row's draft
  // shape is history and nothing offers a button for it.
  const draftExecutable = pending ? canExecuteDraft(row) : true;
  const resolvedAt =
    row.executed_at ?? row.rejected_at ?? (mapped.status === 'done' ? row.updated_at : null);
  const kinetic = deriveWorkItemKinetic(row);
  return {
    id: `work_item:${row.id}`,
    source: 'work_item',
    sourceRowId: row.id,
    status: mapped.status,
    title: row.title?.trim() || 'Phil action',
    description: row.description?.trim() || null,
    currentStep: kinetic.currentStep,
    kineticEmotion: kinetic.kineticEmotion,
    workspaceTabId: resolveWorkspaceTab(row.capability_key, row.assistant_key),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt,
    resolution: mapped.resolution,
    failureNote: null,
    conversationId: row.conversation_id,
    draftExecutable,
    canDecide: pending && viewerCanApprove && draftExecutable,
    canRedraft: pending && viewerCanApprove && !draftExecutable,
    entityVersion: typeof row.entity_version === 'number' ? row.entity_version : null,
    observedClock,
    changesSinceProposal: changesSinceProposal(orgClock, observedClock),
    orgClockAtLoad: typeof orgClock === 'number' ? orgClock : null,
    proposer: parseTaskProposer(row.approval_route, row.requested_by),
    domainReview: parseWorkItemDomainReview({
      capabilityKey: row.capability_key,
      draftAction: row.draft_action,
      approvalRoute: row.approval_route,
    }),
    stagedFields: pending ? parseStagedFields(row.draft_action) : [],
  };
}

export function mapJobRow(row: PhilJobRow): AgentTaskRecord | null {
  const mapped = JOB_STATUS_MAP[row.status];
  if (!mapped || !row.id) return null;
  const terminal = mapped.status === 'done' || mapped.status === 'failed';
  const kinetic = deriveJobKinetic(row);
  return {
    id: `job:${row.id}`,
    source: 'job',
    sourceRowId: row.id,
    status: mapped.status,
    title: humanizeJobType(row.job_type),
    description: null,
    currentStep: kinetic.currentStep,
    kineticEmotion: kinetic.kineticEmotion,
    workspaceTabId: resolveWorkspaceTab(row.job_type),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: terminal ? row.updated_at : null,
    resolution: mapped.resolution,
    failureNote: mapped.status === 'failed' ? extractJobFailureNote(row.result) : null,
    conversationId: null,
    draftExecutable: true,
    canDecide: false,
    canRedraft: false,
    entityVersion: null,
    observedClock: null,
    changesSinceProposal: null,
    orgClockAtLoad: null,
    proposer: null,
    domainReview: null,
  };
}

function byTimeDesc(a: string | null, b: string | null): number {
  return (b ? Date.parse(b) : 0) - (a ? Date.parse(a) : 0);
}

/** Map both sources, drop unmappable rows, newest activity first. */
export function buildLedger(
  workItems: readonly PhilWorkItemRow[],
  jobs: readonly PhilJobRow[],
  viewerCanApprove: boolean,
  canExecuteDraft: DraftExecutableCheck,
  orgClock: number | null = null,
): AgentTaskRecord[] {
  const records: AgentTaskRecord[] = [];
  for (const row of workItems) {
    const record = mapWorkItemRow(row, viewerCanApprove, canExecuteDraft, orgClock);
    if (record) records.push(record);
  }
  for (const row of jobs) {
    const record = mapJobRow(row);
    if (record) records.push(record);
  }
  return records.sort((a, b) => byTimeDesc(a.updatedAt, b.updatedAt));
}

export function groupLedger(records: readonly AgentTaskRecord[]): AgentTaskGroups {
  return {
    needsApproval: records.filter((r) => r.status === 'needs_approval'),
    running: records.filter((r) => r.status === 'running'),
    recent: records
      .filter((r) => r.status === 'done' || r.status === 'failed')
      .sort((a, b) => byTimeDesc(a.resolvedAt ?? a.updatedAt, b.resolvedAt ?? b.updatedAt)),
  };
}

/**
 * Orbs are ambient presence, not the record: a running row untouched for this
 * long has no live worker behind it (observed on prod: jobs stuck in
 * pending/processing for weeks), so it keeps its honest ledger row but earns
 * no orb. Nothing is marked failed that the record does not say.
 */
export const ORB_FRESHNESS_WINDOW_MS = 24 * 60 * 60 * 1000;

export function isOrbFresh(record: AgentTaskRecord, nowMs: number): boolean {
  const updated = Date.parse(record.updatedAt);
  return !Number.isNaN(updated) && nowMs - updated < ORB_FRESHNESS_WINDOW_MS;
}

const STATUS_LABELS: Record<AgentTaskStatus, string> = {
  needs_approval: 'Needs your approval',
  running: 'Running',
  done: 'Done',
  failed: 'Failed',
};

/**
 * "3 changes since Phil proposed this". The count is what the person needs;
 * the clock behind it is never shown as a number.
 */
export function changesSinceLabel(count: number): string {
  const n = Math.max(0, Math.floor(count));
  return n === 1 ? '1 change since Phil proposed this' : `${n} changes since Phil proposed this`;
}

export function statusLabelFor(record: AgentTaskRecord): string {
  if (record.resolution === 'rejected') return 'Declined';
  if (record.resolution === 'cancelled') return 'Cancelled';
  return STATUS_LABELS[record.status];
}

/** Locale-aware "4 minutes ago" via Intl; empty string for unparseable dates. */
export function relativeTimeLabel(iso: string | null, now: Date = new Date()): string {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const deltaSeconds = Math.round((then - now.getTime()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  const magnitude = Math.abs(deltaSeconds);
  if (magnitude < 60) return formatter.format(Math.trunc(deltaSeconds / 1), 'second');
  if (magnitude < 3600) return formatter.format(Math.trunc(deltaSeconds / 60), 'minute');
  if (magnitude < 86400) return formatter.format(Math.trunc(deltaSeconds / 3600), 'hour');
  return formatter.format(Math.trunc(deltaSeconds / 86400), 'day');
}

/** Status-aware timestamp line, e.g. "Started 4 minutes ago". */
export function taskTimestampLabel(record: AgentTaskRecord, now: Date = new Date()): string {
  if (record.status === 'needs_approval') {
    return `Requested ${relativeTimeLabel(record.createdAt, now)}`.trim();
  }
  if (record.status === 'running') {
    return `Started ${relativeTimeLabel(record.createdAt, now)}`.trim();
  }
  const when = relativeTimeLabel(record.resolvedAt ?? record.updatedAt, now);
  return `${statusLabelFor(record)} ${when}`.trim();
}

/**
 * Why a pending row cannot be approved, in the words a director would use.
 *
 * Deliberately not "executor namespace mismatch". The person reading this did
 * nothing wrong and cannot fix the draft; they only need to know that clicking
 * Approve would fail and that asking again is the way through.
 */
export const DEAD_DRAFT_REASON =
  "This draft cannot run any more, so approving it would fail. Ask Phil to draft it again against today's data.";

/** The note stamped on a dead row when it is retired in favour of a fresh draft. */
export const REDRAFT_RESOLUTION_NOTE =
  'Retired from the trail: the stored draft had no runnable action left, and a fresh draft was requested.';

/**
 * The sentence handed back to Phil when a dead draft is re-upped.
 *
 * It names the work and says explicitly not to reuse the old draft, because the
 * old draft is exactly what is broken and a model told only "do this again" will
 * reach for it.
 */
export function redraftPromptFor(record: AgentTaskRecord): string {
  const where = workspaceLabelForTab(record.workspaceTabId);
  return (
    `Draft this ${where} action again from scratch, against today's data: ${record.title}. ` +
    'The earlier draft is no longer runnable, so please build a new one rather than reusing it.'
  );
}
