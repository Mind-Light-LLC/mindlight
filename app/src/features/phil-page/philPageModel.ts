/**
 * The Phil page's rules, with no React and no network, so each is tested without
 * a browser. Rows are only ever built from real records: the agent-task ledger
 * (`phil_work_items`, `phil_jobs`) and the org turn log (`phil_turns`). Unknown is
 * never rendered as zero (DR-006): a read that has not answered says so.
 */
import type { PhilJobRow } from '@api';
import type { AgentTaskRecord } from '@features/agent-tasks';
import { canControlPhil, cancellableJobIdOf, turnActorLabel } from './philPageOperatorModel';

export { canControlPhil, cancellableJobIdOf, turnActorLabel };

/** The Phil page's address inside the `phil` tab. Bare `phil` stays the conversation. */
export const PHIL_OVERVIEW_TAB_ID = 'phil:overview';

export const isPhilOverviewTab = (tabId: unknown): boolean => tabId === PHIL_OVERVIEW_TAB_ID;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What a job handler last reported in `phil_jobs.progress` (philJobs/types.ts). */
export interface JobProgress {
  done: number;
  total: number;
  message: string | null;
}

/** The job's own step counts, or null when it reported nothing usable. */
export function readJobProgress(progress: unknown): JobProgress | null {
  if (!progress || typeof progress !== 'object' || Array.isArray(progress)) return null;
  const { done, total, message } = progress as Record<string, unknown>;
  if (typeof done !== 'number' || typeof total !== 'number') return null;
  if (!Number.isFinite(done) || !Number.isFinite(total) || total < 1 || done < 0) return null;
  const whole = Math.floor(total);
  const text = typeof message === 'string' ? message.trim() : '';
  return { done: Math.min(Math.floor(done), whole), total: whole, message: text || null };
}

export interface WorkingRow {
  id: string;
  title: string;
  progress: JobProgress | null;
  /** What it is doing, in its own words. Null rather than a guess. */
  note: string | null;
  /** When it started, or when the approved action began; null while queued. */
  since: string | null;
  queued: boolean;
}

/** The ledger's running records, with each job's reported progress joined on. */
export function buildWorkingRows(
  running: readonly AgentTaskRecord[],
  jobs: readonly PhilJobRow[],
): WorkingRow[] {
  const jobsById = new Map(jobs.map((job) => [job.id, job]));
  return running.map((record) => {
    const job = record.source === 'job' ? jobsById.get(record.sourceRowId) : undefined;
    const progress = job ? readJobProgress(job.progress) : null;
    const queued = job?.status === 'pending';
    const ownWords = record.source === 'work_item' ? (record.currentStep ?? null) : null;
    return {
      id: record.id,
      title: record.title,
      progress,
      note: progress?.message ?? (queued ? 'Waiting to start' : ownWords),
      since: job ? job.started_at : record.updatedAt,
      queued,
    };
  });
}

const DOORS: Record<string, string> = {
  web: 'Workspace',
  sms: 'SMS',
  mms: 'Field line',
  whatsapp: 'WhatsApp',
  imessage: 'iMessage',
};

/** The door a turn came through (`phil_turns.channel`), in the reader's words. */
export const doorLabel = (channel: string): string =>
  DOORS[channel] ?? (channel.trim() || 'Not recorded');

export type ResultTone = 'done' | 'wait' | 'off';

/** `PhilStatus` (supabase/functions/_shared/phil/envelope.ts), in plain words. */
const RESULTS: Record<string, { label: string; tone: ResultTone }> = {
  completed: { label: 'Answered', tone: 'done' },
  clarify: { label: 'Asked a question back', tone: 'wait' },
  abstained: { label: 'Said it did not know', tone: 'off' },
  blocked: { label: 'Stopped by a rule', tone: 'off' },
  denied: { label: 'Not allowed', tone: 'off' },
  support: { label: 'Passed to support', tone: 'off' },
};

export function turnResult(status: string): { label: string; tone: ResultTone } {
  const known = RESULTS[status];
  if (known) return known;
  const raw = status.trim();
  return { label: raw ? `Recorded as ${raw}` : 'No result recorded', tone: 'off' };
}

/** One line of text, cut at a word boundary near `max` characters. */
export function clip(text: string, max = 120): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

interface Seat {
  profile_id?: unknown;
  status?: unknown;
  role?: unknown;
  operator_role?: unknown;
}

/**
 * Whether the viewer passes the live `phil_turns` read policy, "Org admins can
 * read their own Phil turns" (read on production 2026-11-13): an active seat whose
 * operator role is owner or admin or, with no operator role, whose team role sits
 * in tier 0 or 1. Mirrored so an empty log is never shown to someone the policy
 * hands nothing. The policy is the enforcement; this only decides what to say.
 */
export function canReadTurnLog(
  team: unknown,
  userId: string | null,
  tierOf: (role: string | null) => number,
): boolean {
  if (!userId || !Array.isArray(team)) return false;
  return (team as Array<Seat | null>).some((seat) => {
    if (!seat || seat.profile_id !== userId || seat.status !== 'active') return false;
    const operator = typeof seat.operator_role === 'string' ? seat.operator_role.toLowerCase() : '';
    const role = typeof seat.role === 'string' ? seat.role : null;
    const effective = operator !== '' ? operator : tierOf(role) <= 1 ? 'admin' : 'member';
    return effective === 'owner' || effective === 'admin';
  });
}

/** Active seats on the team as the workspace loaded it; null when it has not. */
export function countActiveSeats(team: unknown): number | null {
  if (!Array.isArray(team)) return null;
  return (team as Array<Seat | null>).filter((seat) => seat?.status === 'active').length;
}

export type DoorTone = 'on' | 'off' | 'unknown';

export interface DoorTile {
  id: string;
  name: string;
  status: string;
  tone: DoorTone;
  detail: string;
}

export interface DoorFacts {
  /** A Pro-eligible plan, which SMS and WhatsApp turns require. Null while unknown. */
  textOnPlan: boolean | null;
  /** The outside-agents switch (phil-ops agent-access-get). Null while unread or failed. */
  agentAccess: boolean | null;
  /** Active outside-agent keys. Null when this viewer may not list them or the read failed. */
  agentKeys: number | null;
}

/**
 * Where people reach Phil, from facts the product enforces: the web workspace,
 * iMessage for verified staff phones (open to every workspace), SMS and WhatsApp
 * on one number behind the Pro plan (phil channelIngress), and outside agents
 * behind the per-organization switch. Slack is not a door yet, so it is not shown.
 */
export function buildDoors(facts: DoorFacts): DoorTile[] {
  const text: DoorTile =
    facts.textOnPlan === null
      ? {
          id: 'text',
          name: 'SMS and WhatsApp',
          status: 'No data yet',
          tone: 'unknown',
          detail: 'Your plan has not loaded yet.',
        }
      : facts.textOnPlan
        ? {
            id: 'text',
            name: 'SMS and WhatsApp',
            status: 'On',
            tone: 'on',
            detail: "One Phil number answers staff phones and each program's field line.",
          }
        : {
            id: 'text',
            name: 'SMS and WhatsApp',
            status: 'Not on your plan',
            tone: 'off',
            detail: 'Texting Phil by SMS or WhatsApp needs the Pro plan.',
          };
  const keys =
    facts.agentKeys === null
      ? 'Approvers can see which keys are connected.'
      : `${plural(facts.agentKeys, 'key', 'keys')} connected.`;
  const agents: DoorTile =
    facts.agentAccess === null
      ? {
          id: 'agents',
          name: 'Other agents',
          status: 'No data yet',
          tone: 'unknown',
          detail: 'The outside agents setting did not load.',
        }
      : facts.agentAccess
        ? {
            id: 'agents',
            name: 'Other agents',
            status: 'On',
            tone: 'on',
            detail: `Anything an outside agent proposes waits for a person. ${keys}`,
          }
        : {
            id: 'agents',
            name: 'Other agents',
            status: 'Off',
            tone: 'off',
            detail: 'An owner or admin can turn outside agents on in Settings.',
          };
  return [
    {
      id: 'workspace',
      name: 'Workspace',
      status: 'On',
      tone: 'on',
      detail: 'Everyone with a seat here reaches Phil.',
    },
    {
      id: 'imessage',
      name: 'iMessage',
      status: 'On',
      tone: 'on',
      detail: 'Staff text Phil from a phone verified in their profile.',
    },
    text,
    agents,
  ];
}

export interface ReachGroup {
  id: string;
  name: string;
  count: string;
  doors: string[];
  detail: string;
}

/** Who can reach Phil, by the principal kinds in supabase/functions/_shared/philChannel.ts. */
export function buildReachGroups(staff: number | null, textOnPlan: boolean | null): ReachGroup[] {
  return [
    {
      id: 'staff',
      name: 'Staff and board',
      count: staff === null ? 'No data yet' : plural(staff, 'person', 'people'),
      doors: ['Workspace', 'iMessage', ...(textOnPlan ? ['SMS', 'WhatsApp'] : [])],
      detail:
        "Phil answers from what each person's seat may see and drafts actions for a person to approve.",
    },
    {
      id: 'field',
      name: 'Field crew and volunteers',
      count: 'Set up per program',
      doors: ['Field line'],
      detail:
        "A program adds its crew's phones. What they text is logged to that program for a lead to confirm.",
    },
    {
      id: 'supporters',
      name: 'Donors and supporters',
      count: 'Not connected',
      doors: [],
      detail: 'No door reaches Phil for donors or supporters yet.',
    },
  ];
}

export type LedgerState =
  { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; waiting: number; working: number };

/** The one-line brief beside the orb: what waits, then what runs. */
export function briefLine(state: LedgerState): { strong: string; rest: string } {
  if (state.kind === 'loading') {
    return { strong: '', rest: 'Reading what Phil is doing and what waits on a decision.' };
  }
  if (state.kind === 'error') {
    return { strong: '', rest: "Phil's task list did not load, so nothing here is counted yet." };
  }
  const strong =
    state.waiting === 0
      ? 'Nothing waits on a decision.'
      : `${plural(state.waiting, 'approval is', 'approvals are')} waiting.`;
  const rest =
    state.working === 0
      ? ' Phil is not running anything right now.'
      : ` Phil is working on ${plural(state.working, 'thing', 'things')} right now.`;
  return { strong, rest };
}

/** The status pill in the header. Null until the ledger has answered. */
export function statusPill(state: LedgerState, paused = false): string | null {
  if (state.kind !== 'ready') return null;
  if (paused) return 'Paused';
  return state.working === 0
    ? 'Standing by'
    : `Working on ${plural(state.working, 'thing', 'things')}`;
}

/** A time of day for today, a short date otherwise. */
export function formatWhen(iso: string, now: Date): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return 'Time not recorded';
  return at.toDateString() === now.toDateString()
    ? at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "started 9 min ago", or null when the start is unknown or in the future. */
export function formatStarted(iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const ms = now.getTime() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'started just now';
  if (minutes < 60) return `started ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `started ${plural(hours, 'hour', 'hours')} ago`;
  return `started ${plural(Math.floor(hours / 24), 'day', 'days')} ago`;
}
