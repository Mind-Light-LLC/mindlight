import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  selectNextStepForAssignee,
  setupProgressByHorizon,
  type WorkspaceSetupRow,
  type WorkspaceSetupStatus,
} from './workspaceSetupTypes';

const list = vi.fn();
const updateWhere = vi.fn();

vi.mock('@api/client', () => ({
  default: {
    list: (...args: unknown[]) => list(...args),
    updateWhere: (...args: unknown[]) => updateWhere(...args),
  },
}));

const { workspaceSetupApi } = await import('./workspaceSetup');

type UpdateCall = [string, Record<string, unknown>, Record<string, unknown>];

function lastUpdate(): UpdateCall {
  const call = updateWhere.mock.calls.at(-1);
  if (!call) throw new Error('updateWhere was not called');
  return call as UpdateCall;
}

function makeRow(
  step_key: string,
  sort_index: number,
  status: WorkspaceSetupStatus,
  extra: Partial<WorkspaceSetupRow> = {},
): WorkspaceSetupRow {
  return {
    id: `id-${step_key}`,
    nonprofit_id: 'org-1',
    step_key,
    sort_index,
    cost: 'owner_knowledge',
    status,
    unlocks: null,
    delegated_to_email: null,
    delegated_at: null,
    completed_at: null,
    detail: {},
    created_at: '2026-11-18T00:00:00Z',
    updated_at: '2026-11-18T00:00:00Z',
    ...extra,
  };
}

describe('workspaceSetupApi.listSteps', () => {
  beforeEach(() => {
    list.mockReset();
    updateWhere.mockReset();
  });

  it('reads the ladder scoped to the organization, in sort order', async () => {
    list.mockResolvedValue({ data: [{ step_key: 'confirm_identity' }], error: null });
    const result = await workspaceSetupApi.listSteps('org-1');
    expect(list).toHaveBeenCalledWith(
      'workspace_setup',
      { nonprofit_id: 'org-1' },
      { orderBy: 'sort_index', ascending: true },
    );
    expect(result.data).toHaveLength(1);
    expect(result.error).toBeNull();
  });

  it('returns an empty list and the error, never a throw', async () => {
    list.mockResolvedValue({ data: null, error: new Error('refused') });
    const result = await workspaceSetupApi.listSteps('org-1');
    expect(result.data).toEqual([]);
    expect(result.error?.message).toBe('refused');
  });
});

describe('workspaceSetupApi.setStepStatus', () => {
  beforeEach(() => {
    list.mockReset();
    updateWhere.mockReset();
    updateWhere.mockResolvedValue({ error: null });
  });

  it('scopes the write by organization and step', async () => {
    await workspaceSetupApi.setStepStatus({
      nonprofitId: 'org-1',
      stepKey: 'confirm_identity',
      status: 'active',
    });
    const [table, where, payload] = lastUpdate();
    expect(table).toBe('workspace_setup');
    expect(where).toEqual({ nonprofit_id: 'org-1', step_key: 'confirm_identity' });
    expect(payload).toEqual({ status: 'active' });
  });

  it('records completed_at and completed_via web by default on done', async () => {
    await workspaceSetupApi.setStepStatus({
      nonprofitId: 'org-1',
      stepKey: 'review_filing',
      status: 'done',
    });
    const [, , payload] = lastUpdate();
    expect(payload.status).toBe('done');
    expect(payload.completed_via).toBe('web');
    expect(typeof payload.completed_at).toBe('string');
  });

  it('records the channel and optional evidence_ref when provided', async () => {
    await workspaceSetupApi.setStepStatus({
      nonprofitId: 'org-1',
      stepKey: 'enter_first_grant',
      status: 'done',
      completedVia: 'imessage',
      detail: { kept: 2 },
      evidenceRef: { kind: 'grant_award', id: 'grant-42' },
    });
    const [, , payload] = lastUpdate();
    expect(payload.completed_via).toBe('imessage');
    expect(payload.detail).toEqual({ kept: 2 });
    expect(payload.evidence_ref).toEqual({ kind: 'grant_award', id: 'grant-42' });
  });

  it('allows clearing evidence_ref explicitly with null while omitting when undefined', async () => {
    await workspaceSetupApi.setStepStatus({
      nonprofitId: 'org-1',
      stepKey: 'enter_first_grant',
      status: 'pending',
      evidenceRef: null,
    });
    const [, , payload] = lastUpdate();
    expect(payload).toEqual({ status: 'pending', evidence_ref: null });
  });

  it('does not stamp a completion time or channel on skipped', async () => {
    await workspaceSetupApi.setStepStatus({
      nonprofitId: 'org-1',
      stepKey: 'keep_grants',
      status: 'skipped',
    });
    const [, , payload] = lastUpdate();
    expect(payload).toEqual({ status: 'skipped' });
  });

  it('surfaces the write error in the envelope without throwing', async () => {
    updateWhere.mockResolvedValue({ error: new Error('rls') });
    const result = await workspaceSetupApi.setStepStatus({
      nonprofitId: 'org-1',
      stepKey: 'confirm_identity',
      status: 'done',
    });
    expect(result.error?.message).toBe('rls');
  });
});

describe('workspaceSetupApi.assignStep', () => {
  beforeEach(() => {
    list.mockReset();
    updateWhere.mockReset();
    updateWhere.mockResolvedValue({ error: null });
  });

  it('assigns a step to a profile with due_at and returns { data, error: null }', async () => {
    const result = await workspaceSetupApi.assignStep({
      nonprofitId: 'org-1',
      stepKey: 'connect_accounting',
      assignedToProfileId: '11111111-2222-3333-4444-555555555555',
      dueAt: '2026-11-25T17:00:00Z',
    });
    const [table, where, payload] = lastUpdate();
    expect(table).toBe('workspace_setup');
    expect(where).toEqual({ nonprofit_id: 'org-1', step_key: 'connect_accounting' });
    expect(payload).toEqual({
      assigned_to_profile_id: '11111111-2222-3333-4444-555555555555',
      due_at: '2026-11-25T17:00:00Z',
    });
    expect(result).toEqual({
      data: {
        assigned_to_profile_id: '11111111-2222-3333-4444-555555555555',
        due_at: '2026-11-25T17:00:00Z',
      },
      error: null,
    });
  });

  it('clears assignment and defaults due_at to null when omitted', async () => {
    const result = await workspaceSetupApi.assignStep({
      nonprofitId: 'org-1',
      stepKey: 'connect_accounting',
      assignedToProfileId: null,
    });
    const [, , payload] = lastUpdate();
    expect(payload).toEqual({ assigned_to_profile_id: null, due_at: null });
    expect(result.data).toEqual({ assigned_to_profile_id: null, due_at: null });
    expect(result.error).toBeNull();
  });

  it('returns { data: null, error } without throwing on write error or rejection', async () => {
    updateWhere.mockResolvedValueOnce({ error: new Error('rls denied') });
    const denied = await workspaceSetupApi.assignStep({
      nonprofitId: 'org-1',
      stepKey: 'connect_bank',
      assignedToProfileId: 'prof-1',
    });
    expect(denied.data).toBeNull();
    expect(denied.error?.message).toBe('rls denied');

    updateWhere.mockRejectedValueOnce(new Error('network down'));
    const rejected = await workspaceSetupApi.assignStep({
      nonprofitId: 'org-1',
      stepKey: 'connect_bank',
      assignedToProfileId: 'prof-1',
    });
    expect(rejected.data).toBeNull();
    expect(rejected.error?.message).toBe('network down');
  });
});

describe('workspaceSetupApi.delegateStep', () => {
  it('parks the step as waiting with the delegate recorded', async () => {
    updateWhere.mockReset();
    updateWhere.mockResolvedValue({ error: null });
    await workspaceSetupApi.delegateStep({
      nonprofitId: 'org-1',
      stepKey: 'connect_bank',
      email: 'books@mindlight.studio',
    });
    const [, where, payload] = lastUpdate();
    expect(where).toEqual({ nonprofit_id: 'org-1', step_key: 'connect_bank' });
    expect(payload.status).toBe('waiting');
    expect(payload.delegated_to_email).toBe('books@mindlight.studio');
    expect(typeof payload.delegated_at).toBe('string');
  });
});

describe('setupProgressByHorizon and selectNextStepForAssignee', () => {
  it('buckets settled and total counts across day_1, day_7, and day_30 with legacy fallback', () => {
    const rows = [
      makeRow('confirm_programs', 10, 'done'),
      makeRow('assemble_workspace_kit', 25, 'pending', { horizon: 'day_1' }),
      makeRow('connect_bank', 30, 'skipped', { horizon: 'day_7' }),
      makeRow('enter_first_grant', 55, 'waiting', { horizon: 'day_7' }),
      makeRow('complete_first_approval', 75, 'done', { horizon: 'day_30' }),
    ];
    expect(setupProgressByHorizon(rows)).toEqual({
      day_1: { settled: 1, total: 2 },
      day_7: { settled: 1, total: 2 },
      day_30: { settled: 1, total: 1 },
    });
    expect(setupProgressByHorizon([])).toEqual({
      day_1: { settled: 0, total: 0 },
      day_7: { settled: 0, total: 0 },
      day_30: { settled: 0, total: 0 },
    });
  });

  it('prioritizes steps assigned to profileId, falls back to unassigned, and skips others or waiting', () => {
    const rows = [
      makeRow('other_user_step', 10, 'active', { assigned_to_profile_id: 'prof-other' }),
      makeRow('unassigned_step', 20, 'pending', { assigned_to_profile_id: null }),
      makeRow('my_waiting_step', 30, 'waiting', { assigned_to_profile_id: 'prof-me' }),
      makeRow('my_pending_step', 55, 'pending', { assigned_to_profile_id: 'prof-me' }),
    ];
    expect(selectNextStepForAssignee(rows, 'prof-me')?.step_key).toBe('my_pending_step');
    expect(selectNextStepForAssignee(rows, 'prof-third')?.step_key).toBe('unassigned_step');
    expect(selectNextStepForAssignee(rows, null)?.step_key).toBe('unassigned_step');
    expect(selectNextStepForAssignee([rows[0], rows[2]], 'prof-me')).toBeNull();
  });
});
