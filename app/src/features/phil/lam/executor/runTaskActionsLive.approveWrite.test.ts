import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assistantActions } from '@api';
import { runTaskActionsLive } from './runTaskActionsLive';
import { stagedActionIdFor } from './approvedWriteStep';
import type { TaskActionRunnerDeps } from './taskActionRunnerDeps';

const UNDO_UNTIL = '2026-12-09T18:02:00.000Z';

const eventStep = (args: Record<string, unknown> = { name: 'Donor Appreciation Brunch' }) => ({
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Stage event-create for approval',
  actionKind: 'assistant_action',
  target: 'event-create',
  args,
  risk: 'commits_on_approve',
});

function deps(approveWrite?: TaskActionRunnerDeps['approveWrite']): TaskActionRunnerDeps {
  return {
    nonprofitId: 'np-test',
    auditContext: { userId: 'u1', conversationId: 'c1', assistantRunId: 'run-1' },
    navigate: vi.fn(),
    ...(approveWrite ? { approveWrite } : {}),
  };
}

const committed = vi.fn(async () => ({
  ok: true as const,
  receipt: {
    writeAction: 'event-create',
    recordId: 'evt-1',
    recordLink: '/dashboard?tab=events',
    auditId: 'e7a2c0d1',
    auditRecordId: 'e7a2c0d1-1111-4222-8333-444455556666',
    undoUntil: UNDO_UNTIL,
    undoWindowSeconds: 120,
    message: 'created',
  },
}));

describe('runTaskActionsLive approved writes (phil.action_receipts)', () => {
  let executeSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    committed.mockClear();
    executeSpy = vi.spyOn(assistantActions, 'execute');
  });
  afterEach(() => executeSpy.mockRestore());

  it('flag off (no approveWrite): an approved event-create stays blocked exactly as before', async () => {
    const receipt = await runTaskActionsLive([eventStep()], {
      mode: 'apply_plan',
      explicitUserConfirmed: true,
      deps: deps(),
    });
    expect(receipt.steps[0]).toMatchObject({
      status: 'blocked',
      detail: 'write_action_not_executed_v1',
    });
    expect(receipt.steps[0]).not.toHaveProperty('approvedWrite');
    expect(executeSpy).not.toHaveBeenCalled();
  });

  it('flag on: Approve sends the staged event to approve-staged-write and keeps the receipt', async () => {
    const receipt = await runTaskActionsLive([eventStep()], {
      mode: 'apply_plan',
      explicitUserConfirmed: true,
      deps: deps(committed),
    });
    expect(committed).toHaveBeenCalledWith({
      writeAction: 'event-create',
      stagedActionId: 'run:run-1:0:event-create',
      payload: { name: 'Donor Appreciation Brunch' },
      conversationId: 'c1',
      runId: 'run-1',
    });
    expect(receipt.steps[0]).toMatchObject({
      status: 'ok',
      detail: 'approved_write_committed',
      approvedWrite: {
        outcome: 'committed',
        writeAction: 'event-create',
        title: 'Donor Appreciation Brunch',
        recordId: 'evt-1',
        recordLink: '/dashboard?tab=events',
        auditId: 'e7a2c0d1',
        undoUntil: UNDO_UNTIL,
      },
    });
    expect(executeSpy).not.toHaveBeenCalled();
  });

  it('a server refusal is kept in its own words and nothing is claimed', async () => {
    const refuse = vi.fn(async () => ({
      ok: false as const,
      reason: 'role_tier_too_low',
      message: 'Your role does not allow this action. Ask a workspace approver.',
    }));
    const receipt = await runTaskActionsLive([eventStep()], {
      mode: 'apply_plan',
      explicitUserConfirmed: true,
      deps: deps(refuse),
    });
    expect(receipt.steps[0]).toMatchObject({
      status: 'blocked',
      approvedWrite: {
        outcome: 'refused',
        reason: 'role_tier_too_low',
        message: 'Your role does not allow this action. Ask a workspace approver.',
      },
    });
  });

  it('never approves without an explicit confirmation, in auto modes, or for other writes', async () => {
    const unconfirmed = await runTaskActionsLive([eventStep()], {
      mode: 'apply_plan',
      explicitUserConfirmed: false,
      deps: deps(committed),
    });
    expect(unconfirmed.steps[0]?.status).toBe('skipped');

    const auto = await runTaskActionsLive([eventStep()], {
      mode: 'auto_safe_only',
      deps: deps(committed),
    });
    expect(auto.steps[0]?.status).toBe('skipped');

    const other = await runTaskActionsLive([{ ...eventStep(), target: 'donor-add' }], {
      mode: 'apply_plan',
      explicitUserConfirmed: true,
      deps: deps(committed),
    });
    expect(other.steps[0]?.detail).toBe('write_action_not_executed_v1');
    expect(committed).not.toHaveBeenCalled();
  });

  it('keys the staged action by run and step, or by payload when there is no run', () => {
    const step = {
      ...eventStep(),
      taskActionVersion: 1 as const,
      actionKind: 'assistant_action' as const,
      risk: 'commits_on_approve' as const,
    };
    expect(stagedActionIdFor(step, { runId: 'r9', conversationId: 'c1' })).toBe(
      'run:r9:0:event-create',
    );
    const a = stagedActionIdFor(step, { runId: null, conversationId: 'c1' });
    const b = stagedActionIdFor(
      { ...step, args: { name: 'Other' } },
      { runId: null, conversationId: 'c1' },
    );
    const a2 = stagedActionIdFor(
      { ...step, args: { name: 'Donor Appreciation Brunch' } },
      { runId: null, conversationId: 'c1' },
    );
    expect(a).toMatch(/^conv:c1:0:event-create:[0-9a-f]{8}$/);
    expect(a).not.toBe(b);
    expect(a).toBe(a2);
  });
});
