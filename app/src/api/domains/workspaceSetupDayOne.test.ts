import { describe, expect, it } from 'vitest';
import {
  DAY_ONE_STEP_KEYS,
  dayOneProgress,
  isDayOneStepKey,
  stepsCompletedElsewhere,
} from './workspaceSetupDayOne';
import type { WorkspaceSetupRow, WorkspaceSetupStatus } from './workspaceSetupTypes';

function row(
  step_key: string,
  status: WorkspaceSetupStatus,
  extra: Partial<WorkspaceSetupRow> = {},
): WorkspaceSetupRow {
  return {
    id: `id-${step_key}`,
    nonprofit_id: 'org-1',
    step_key,
    sort_index: 0,
    cost: 'derived',
    status,
    unlocks: null,
    delegated_to_email: null,
    delegated_at: null,
    completed_at: null,
    completed_via: null,
    detail: {},
    created_at: '2026-10-30T00:00:00Z',
    updated_at: '2026-10-30T00:00:00Z',
    ...extra,
  };
}

const freshLadder = (): WorkspaceSetupRow[] => [
  row('enable_giving', 'pending', { sort_index: 80 }),
  row('keep_grants', 'pending', { sort_index: 8 }),
  row('review_filing', 'pending', { sort_index: 6 }),
  row('create_account', 'pending', { sort_index: 4 }),
  row('confirm_identity', 'pending', { sort_index: 2 }),
  row('confirm_programs', 'pending', { sort_index: 10 }),
];

function withStep(
  rows: WorkspaceSetupRow[],
  key: string,
  patch: Partial<WorkspaceSetupRow>,
): WorkspaceSetupRow[] {
  return rows.map((candidate) =>
    candidate.step_key === key ? { ...candidate, ...patch } : candidate,
  );
}

describe('DAY_ONE_STEP_KEYS', () => {
  it('names the four confirmations in the order they are asked', () => {
    expect([...DAY_ONE_STEP_KEYS]).toEqual([
      'confirm_identity',
      'create_account',
      'review_filing',
      'keep_grants',
    ]);
    expect(isDayOneStepKey('review_filing')).toBe(true);
    expect(isDayOneStepKey('confirm_programs')).toBe(false);
  });
});

describe('dayOneProgress', () => {
  it('starts a new organization at confirm_identity with nothing done', () => {
    const progress = dayOneProgress(freshLadder());
    expect(progress.next).toBe('confirm_identity');
    expect(progress.done).toBe(0);
    expect(progress.total).toBe(4);
    expect(progress.settled).toBe(false);
    expect(progress.backfilled).toBe(false);
  });

  it('reports day-one order regardless of row order or sort_index', () => {
    expect(dayOneProgress(freshLadder()).steps.map((step) => step.key)).toEqual([
      ...DAY_ONE_STEP_KEYS,
    ]);
  });

  it('carries the channel and time a step was completed through', () => {
    const rows = withStep(freshLadder(), 'confirm_identity', {
      status: 'done',
      completed_via: 'imessage',
      completed_at: '2026-10-30T09:06:00Z',
    });
    const progress = dayOneProgress(rows);
    expect(progress.steps[0]).toEqual({
      key: 'confirm_identity',
      status: 'done',
      completedVia: 'imessage',
      completedAt: '2026-10-30T09:06:00Z',
    });
    expect(progress.next).toBe('create_account');
    expect(progress.done).toBe(1);
  });

  it('skips over a skipped step and settles when all four are done or skipped', () => {
    let rows = withStep(freshLadder(), 'confirm_identity', { status: 'done' });
    rows = withStep(rows, 'create_account', { status: 'done' });
    rows = withStep(rows, 'review_filing', { status: 'skipped' });
    expect(dayOneProgress(rows).next).toBe('keep_grants');

    const progress = dayOneProgress(withStep(rows, 'keep_grants', { status: 'done' }));
    expect(progress.settled).toBe(true);
    expect(progress.next).toBeNull();
    expect(progress.done).toBe(3);
  });

  it('treats a ladder with no day-one rows as missing, not done', () => {
    const progress = dayOneProgress([row('confirm_programs', 'pending')]);
    expect(progress.steps.every((step) => step.status === 'missing')).toBe(true);
    expect(progress.settled).toBe(false);
    expect(progress.next).toBe('confirm_identity');
    expect(progress.backfilled).toBe(false);
  });

  it('recognizes an organization the migration backfilled as skipped', () => {
    const backfill = { backfill: '20261030050035_day_one_setup_steps' };
    const rows = DAY_ONE_STEP_KEYS.map((key) => row(key, 'skipped', { detail: backfill }));
    const progress = dayOneProgress(rows);
    expect(progress.backfilled).toBe(true);
    expect(progress.settled).toBe(true);
    expect(progress.next).toBeNull();
  });

  it('does not call a step skipped by a person a backfill', () => {
    const rows = DAY_ONE_STEP_KEYS.map((key) => row(key, 'skipped'));
    expect(dayOneProgress(rows).backfilled).toBe(false);
  });
});

describe('stepsCompletedElsewhere', () => {
  it('returns only steps the other channel finished', () => {
    let rows = withStep(freshLadder(), 'confirm_identity', {
      status: 'done',
      completed_via: 'imessage',
    });
    rows = withStep(rows, 'create_account', { status: 'done', completed_via: 'web' });
    expect(stepsCompletedElsewhere(rows, 'web').map((step) => step.key)).toEqual([
      'confirm_identity',
    ]);
    expect(stepsCompletedElsewhere(rows, 'imessage').map((step) => step.key)).toEqual([
      'create_account',
    ]);
  });

  it('ignores a done step with no channel recorded', () => {
    const rows = withStep(freshLadder(), 'confirm_identity', { status: 'done' });
    expect(stepsCompletedElsewhere(rows, 'web')).toEqual([]);
  });
});
