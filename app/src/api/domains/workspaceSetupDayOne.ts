import type { WorkspaceSetupChannel, WorkspaceSetupRow } from './workspaceSetupTypes';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DAY ONE: the four confirmations, read off the setup ladder
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Day one is four steps a new organization confirms rather than types: the
 * organization itself, the account, the last public filing, and which matched
 * grants to keep. They live as rows on `public.workspace_setup` (migration
 * 20261030050035) so the web wizard and Phil over iMessage read and write one
 * record, and whichever channel a person answers in, the other one knows.
 *
 * Pure selectors only, no client and no network, so the rule "never ask twice"
 * is testable on its own. Data access stays in `workspaceSetup.ts`.
 */

export const DAY_ONE_STEP_KEYS = [
  'confirm_identity',
  'create_account',
  'review_filing',
  'keep_grants',
] as const;

export type DayOneStepKey = (typeof DAY_ONE_STEP_KEYS)[number];

export function isDayOneStepKey(key: string): key is DayOneStepKey {
  return (DAY_ONE_STEP_KEYS as readonly string[]).includes(key);
}

export interface DayOneStep {
  key: DayOneStepKey;
  /** `missing` when the ladder has no row for the key (an org seeded before the migration ran). */
  status: WorkspaceSetupRow['status'] | 'missing';
  completedVia: WorkspaceSetupChannel | null;
  completedAt: string | null;
}

export interface DayOneProgress {
  steps: DayOneStep[];
  /** Steps marked done, over the four. Skipped is not done here: it is a step nobody answered. */
  done: number;
  total: number;
  /** All four done or skipped: day one has nothing left to ask. */
  settled: boolean;
  /** The next step to raise, in day-one order, or null when settled. */
  next: DayOneStepKey | null;
  /**
   * Every row was seeded as skipped by the backfill, so this organization
   * predates day one. Home keeps the established briefing instead of the record.
   */
  backfilled: boolean;
}

function stepFor(key: DayOneStepKey, rows: readonly WorkspaceSetupRow[]): DayOneStep {
  const row = rows.find((candidate) => candidate.step_key === key);
  if (!row) return { key, status: 'missing', completedVia: null, completedAt: null };
  return {
    key,
    status: row.status,
    completedVia: row.completed_via ?? null,
    completedAt: row.completed_at,
  };
}

function isBackfilledRow(row: WorkspaceSetupRow | undefined): boolean {
  return row?.status === 'skipped' && typeof row.detail.backfill === 'string';
}

/** Day-one progress for one organization's ladder. Order is the day-one order, not sort_index. */
export function dayOneProgress(rows: readonly WorkspaceSetupRow[]): DayOneProgress {
  const steps = DAY_ONE_STEP_KEYS.map((key) => stepFor(key, rows));
  const done = steps.filter((step) => step.status === 'done').length;
  const settled = steps.every((step) => step.status === 'done' || step.status === 'skipped');
  const next = steps.find((step) => step.status !== 'done' && step.status !== 'skipped');
  const backfilled = DAY_ONE_STEP_KEYS.every((key) =>
    isBackfilledRow(rows.find((row) => row.step_key === key)),
  );
  return {
    steps,
    done,
    total: DAY_ONE_STEP_KEYS.length,
    settled,
    next: next ? next.key : null,
    backfilled,
  };
}

/**
 * Steps the other channel completed, so a surface can say "you confirmed this
 * by text" instead of asking. Pass the channel the caller IS; the result is
 * what the caller did NOT do itself.
 */
export function stepsCompletedElsewhere(
  rows: readonly WorkspaceSetupRow[],
  here: WorkspaceSetupChannel,
): DayOneStep[] {
  return dayOneProgress(rows).steps.filter(
    (step) => step.status === 'done' && step.completedVia !== null && step.completedVia !== here,
  );
}
