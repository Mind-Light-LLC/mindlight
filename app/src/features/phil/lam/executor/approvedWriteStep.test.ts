import { describe, expect, it, vi } from 'vitest';
import type { TaskActionV1 } from '../schema/taskActionTypes';
import {
  approvedWriteFor,
  approvedWriteStepFromOutcome,
  runApprovedWriteStep,
  stagedActionIdFor,
} from './approvedWriteStep';
import type { TaskActionRunnerDeps } from './taskActionRunnerDeps';

const action: TaskActionV1 = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Stage event-create for approval',
  actionKind: 'assistant_action',
  target: 'event-create',
  args: { name: '  ' },
  risk: 'commits_on_approve',
};

const base = { stepIndex: 0, actionKind: 'assistant_action', target: 'event-create' };

function deps(approveWrite?: TaskActionRunnerDeps['approveWrite']): TaskActionRunnerDeps {
  return {
    nonprofitId: 'np1',
    auditContext: { conversationId: 'c1', assistantRunId: null },
    navigate: vi.fn(),
    ...(approveWrite ? { approveWrite } : {}),
  };
}

describe('approvedWriteStep', () => {
  it('offers approveWrite only for a confirmed, approvable commits_on_approve step', () => {
    const approveWrite = vi.fn();
    expect(approvedWriteFor(action, deps(approveWrite), true)).toBe(approveWrite);
    expect(approvedWriteFor(action, deps(), true)).toBeNull();
    expect(approvedWriteFor(action, deps(approveWrite), false)).toBeNull();
    expect(approvedWriteFor({ ...action, risk: 'draft' }, deps(approveWrite), true)).toBeNull();
    expect(
      approvedWriteFor({ ...action, target: 'team-invite' }, deps(approveWrite), true),
    ).toBeNull();
  });

  it('names a blank title the way the server does', () => {
    const step = approvedWriteStepFromOutcome(base, action, {
      ok: true,
      receipt: {
        writeAction: 'event-create',
        recordId: 'evt-1',
        recordLink: '/dashboard?tab=events',
        auditId: 'e7a2c0d1',
        auditRecordId: 'a-1',
        undoUntil: '2026-12-09T18:02:00.000Z',
        undoWindowSeconds: 120,
        message: '',
      },
    });
    expect(step.approvedWrite).toMatchObject({ outcome: 'committed', title: 'Untitled Event' });
  });

  it('marks a lost call as an error, not a refusal', () => {
    const step = approvedWriteStepFromOutcome(base, action, {
      ok: false,
      reason: 'transport_error',
      message: 'Phil could not confirm this.',
    });
    expect(step.status).toBe('error');
    expect(step.approvedWrite).toEqual({
      outcome: 'refused',
      writeAction: 'event-create',
      reason: 'transport_error',
      message: 'Phil could not confirm this.',
    });
  });

  it('sends the payload with a payload-keyed id when there is no run', async () => {
    const approveWrite = vi.fn(async () => ({ ok: false as const, reason: 'x', message: 'no' }));
    await runApprovedWriteStep(action, { ...deps(approveWrite), approveWrite });
    expect(approveWrite).toHaveBeenCalledWith({
      writeAction: 'event-create',
      stagedActionId: stagedActionIdFor(action, { runId: null, conversationId: 'c1' }),
      payload: { name: '  ' },
      conversationId: 'c1',
      runId: null,
    });
  });
});
