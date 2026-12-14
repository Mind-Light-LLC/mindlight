import type { LoopHeartbeatRow } from '@api';

/**
 * The Loop health model: turns `loop:<step>` (platform check) and
 * `loop-ui:<step>` (browser journey) heartbeat rows into one line per step,
 * newest row per step. It never reads greener than the rows: a fail anywhere
 * in a row wins, an unrecognised status is "Not checked", and a newest run over
 * two hours old is marked stale.
 */

export type LoopStepResult = 'pass' | 'fail' | 'not_built' | 'unknown';

export interface LoopStepView {
  probe: string;
  label: string;
  result: LoopStepResult;
  at: string;
  latencyMs: number | null;
  /** Why it failed or is not built, from the row's own detail. */
  reason: string | null;
  /** This step's newest row is older than the stale line. */
  stale: boolean;
}

export interface LoopGroupView {
  key: 'platform' | 'browser';
  title: string;
  lastRunAt: string;
  stale: boolean;
  steps: LoopStepView[];
}

export interface LoopSpeed {
  typingMs: number | null;
  firstTextMs: number | null;
  fullMs: number | null;
  at: string;
}

export type LoopHealthView =
  | { kind: 'empty' }
  | {
      kind: 'runs';
      lastRunAt: string;
      stale: boolean;
      groups: LoopGroupView[];
      speed: LoopSpeed | null;
      counts: Record<LoopStepResult, number>;
    };

export const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

const GROUPS = [
  { key: 'platform', prefix: 'loop:', title: 'Platform check' },
  { key: 'browser', prefix: 'loop-ui:', title: 'Browser journey' },
] as const;

/** Known steps in the order the loop runs them, with plain labels. */
const STEP_LABELS: Record<string, string> = {
  monitor_and_guardrails: 'Inbox watch and guardrails',
  actor_lease_and_journal: 'Run starts and is journaled',
  governed_staging: 'Draft staged for approval',
  approval_notice: 'Approver notified',
  named_approval: 'Named person approves',
  resume_settlement: 'Run resumes after approval',
  send_outbox: 'Outbox sends',
  followup_timer: 'Follow-up timer',
  memory: 'Memory saved',
  scoreboard: 'Scoreboard updated',
  cleanup: 'Test data cleaned up',
  open_workspace: 'Workspace opens',
  ask_question: 'Question answered',
  dock_upload: 'Action dock: upload',
  dock_connect_drive: 'Action dock: connect Drive',
  draft_thank_you: 'Thank-you drafted',
  approve_as_approver: 'Approver approves',
};
const STEP_ORDER = Object.keys(STEP_LABELS);

const RESULTS: readonly LoopStepResult[] = ['pass', 'fail', 'not_built'];
const isResult = (value: unknown): value is LoopStepResult =>
  typeof value === 'string' && (RESULTS as readonly string[]).includes(value);

function humanize(step: string): string {
  const words = step.replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : step;
}

/**
 * P2 writes `loop_status`, P3 writes `verdict`; both mirror it into `state`, and
 * both store not built as status `idle`. The stored status caps the claim: only a
 * `pass` row can read as passed, and an `idle` row is not built or not checked.
 */
export function stepResult(status: string, detail: Record<string, unknown>): LoopStepResult {
  const claims = [detail.loop_status, detail.verdict, detail.state].filter(isResult);
  if (status === 'fail' || claims.includes('fail')) return 'fail';
  const notBuilt = claims.includes('not_built');
  if (status === 'pass') return notBuilt ? 'not_built' : 'pass';
  if (status === 'idle') return notBuilt ? 'not_built' : 'unknown';
  return 'unknown';
}

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

function stepReason(result: LoopStepResult, detail: Record<string, unknown>): string | null {
  if (result === 'pass') return null;
  if (result === 'not_built') return text(detail.not_built_reason) ?? text(detail.reason);
  const problems = Array.isArray(detail.problems)
    ? detail.problems.filter((p): p is string => typeof p === 'string' && p.trim() !== '')
    : [];
  if (problems.length) return problems.join('; ');
  const blocked = text(detail.blocked_by) ?? text(detail.blockedBy);
  return text(detail.reason) ?? (blocked ? `Blocked by ${humanize(blocked)}` : null);
}

const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const ageMs = (iso: string, now: Date) => now.getTime() - new Date(iso).getTime();
const isLater = (a: string, b: string) => Date.parse(a) > Date.parse(b);

function orderOf(step: string): number {
  const index = STEP_ORDER.indexOf(step);
  return index === -1 ? STEP_ORDER.length : index;
}

/** Newest row per probe, grouped by prefix, in loop order (unknown steps last, by name). */
export function buildLoopHealth(rows: readonly LoopHeartbeatRow[], now: Date): LoopHealthView {
  const newest = new Map<string, LoopHeartbeatRow>();
  for (const row of rows) {
    const seen = newest.get(row.probe);
    if (!seen || isLater(row.createdAt, seen.createdAt)) newest.set(row.probe, row);
  }
  const counts: Record<LoopStepResult, number> = { pass: 0, fail: 0, not_built: 0, unknown: 0 };
  const groups: LoopGroupView[] = [];
  for (const group of GROUPS) {
    const steps = [...newest.values()]
      .filter((row) => row.probe.startsWith(group.prefix))
      .map((row): LoopStepView & { step: string } => {
        const step = row.probe.slice(group.prefix.length);
        const result = stepResult(row.status, row.detail);
        counts[result] += 1;
        return {
          step,
          probe: row.probe,
          label: STEP_LABELS[step] ?? humanize(step),
          result,
          at: row.createdAt,
          latencyMs: row.latencyMs,
          reason: stepReason(result, row.detail),
          stale: ageMs(row.createdAt, now) > STALE_AFTER_MS,
        };
      })
      .sort((a, b) => orderOf(a.step) - orderOf(b.step) || a.step.localeCompare(b.step))
      .map(({ step: _step, ...view }) => view);
    if (steps.length === 0) continue;
    const lastRunAt = steps.reduce((max, s) => (isLater(s.at, max) ? s.at : max), steps[0].at);
    groups.push({
      key: group.key,
      title: group.title,
      lastRunAt,
      stale: ageMs(lastRunAt, now) > STALE_AFTER_MS,
      steps,
    });
  }
  if (groups.length === 0) return { kind: 'empty' };
  const lastRunAt = groups.reduce(
    (max, g) => (isLater(g.lastRunAt, max) ? g.lastRunAt : max),
    groups[0].lastRunAt,
  );
  const ask = newest.get('loop-ui:ask_question');
  const speed: LoopSpeed | null = ask
    ? {
        typingMs: num(ask.detail.typingMs),
        firstTextMs: num(ask.detail.firstTextMs),
        fullMs: num(ask.detail.fullMs) ?? ask.latencyMs,
        at: ask.createdAt,
      }
    : null;
  return {
    kind: 'runs',
    lastRunAt,
    stale: ageMs(lastRunAt, now) > STALE_AFTER_MS,
    groups,
    speed,
    counts,
  };
}

/** "3.4 s" with one decimal, or null when not measured. */
export function formatSeconds(ms: number | null): string | null {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return null;
  return `${(ms / 1000).toFixed(1)} s`;
}

/** "just now", "12 min ago", "3 h ago", "2 days ago". */
export function formatAge(iso: string, now: Date): string {
  const ms = ageMs(iso, now);
  if (!Number.isFinite(ms)) return 'time not recorded';
  if (ms < 60_000) return 'just now';
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}
