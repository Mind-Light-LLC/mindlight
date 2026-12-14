import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@api/client', () => ({ default: { invoke } }));

import {
  approveStagedWrite,
  buildApproveStagedWriteArgs,
  buildUndoWriteArgs,
  isPhilApprovableWriteAction,
  readApproveStagedWriteResult,
  readUndoWriteResult,
  undoApprovedWrite,
} from './philApprovedWriteActions';

const COMMITTED = {
  runtime: 'phil',
  action: 'approve-staged-write',
  writeAction: 'event-create',
  committed: true,
  allowed: true,
  id: 'evt-1',
  record: { table: 'nonprofit_events', id: 'evt-1', link: '/dashboard?tab=events' },
  auditId: 'e7a2c0d1',
  auditRecordId: 'e7a2c0d1-1111-4222-8333-444455556666',
  undoUntil: '2026-12-09T18:02:00.000Z',
  undoWindowSeconds: 120,
  message: 'Event created as a draft.',
  reason: null,
};

describe('philApprovedWriteActions', () => {
  beforeEach(() => invoke.mockReset());

  it('approves only the five allowlisted non-money writes in chat', () => {
    expect(isPhilApprovableWriteAction('event-create')).toBe(true);
    expect(isPhilApprovableWriteAction('program-create')).toBe(true);
    expect(isPhilApprovableWriteAction('member-task-assign')).toBe(true);
    expect(isPhilApprovableWriteAction('campaign-create')).toBe(true);
    expect(isPhilApprovableWriteAction('volunteer-opportunity-create')).toBe(true);
    expect(isPhilApprovableWriteAction('donor-add')).toBe(false);
    expect(isPhilApprovableWriteAction('team-invite')).toBe(false);
  });

  it('builds the approve body with optional context only when set', () => {
    const base = {
      nonprofitId: 'np1',
      writeAction: 'event-create',
      stagedActionId: 'run:r1:0:event-create',
      payload: { name: 'Brunch' },
    };
    expect(buildApproveStagedWriteArgs(base)).toEqual({ action: 'approve-staged-write', ...base });
    expect(buildApproveStagedWriteArgs({ ...base, conversationId: 'c1', runId: 'r1' })).toEqual({
      action: 'approve-staged-write',
      ...base,
      conversationId: 'c1',
      runId: 'r1',
    });
  });

  it('builds the undo body from the full audit row id', () => {
    expect(buildUndoWriteArgs({ nonprofitId: 'np1', auditRecordId: 'a-1' })).toEqual({
      action: 'undo-write',
      nonprofitId: 'np1',
      auditRecordId: 'a-1',
    });
  });

  it('reads a committed receipt', () => {
    expect(readApproveStagedWriteResult(COMMITTED)).toEqual({
      ok: true,
      receipt: {
        writeAction: 'event-create',
        recordId: 'evt-1',
        recordLink: '/dashboard?tab=events',
        auditId: 'e7a2c0d1',
        auditRecordId: COMMITTED.auditRecordId,
        undoUntil: COMMITTED.undoUntil,
        undoWindowSeconds: 120,
        message: 'Event created as a draft.',
      },
    });
  });

  it('keeps the server refusal and its words', () => {
    const out = readApproveStagedWriteResult({
      ...COMMITTED,
      committed: false,
      record: null,
      auditId: null,
      auditRecordId: null,
      undoUntil: null,
      reason: 'already_approved',
      message: 'This change was already approved.',
    });
    expect(out).toEqual({
      ok: false,
      reason: 'already_approved',
      message: 'This change was already approved.',
    });
  });

  it('fails closed on a committed answer missing its receipt fields', () => {
    const out = readApproveStagedWriteResult({ ...COMMITTED, auditRecordId: null });
    expect(out.ok).toBe(false);
    expect(readApproveStagedWriteResult('nope').ok).toBe(false);
  });

  it('reads undo results, keeping refusals in the server words', () => {
    expect(readUndoWriteResult({ undone: true, message: 'Undone.', auditId: 'f00d1234' })).toEqual({
      ok: true,
      message: 'Undone.',
      auditId: 'f00d1234',
    });
    expect(
      readUndoWriteResult({
        undone: false,
        reason: 'window_closed',
        message: 'The time to undo this has passed.',
      }),
    ).toEqual({
      ok: false,
      reason: 'window_closed',
      message: 'The time to undo this has passed.',
    });
  });

  it('invokes the phil function and reports a transport fault as such', async () => {
    invoke.mockResolvedValueOnce({ data: COMMITTED, error: null });
    const ok = await approveStagedWrite({
      nonprofitId: 'np1',
      writeAction: 'event-create',
      stagedActionId: 's1',
      payload: {},
    });
    expect(invoke).toHaveBeenCalledWith(
      'phil',
      expect.objectContaining({ action: 'approve-staged-write' }),
    );
    expect(ok.ok).toBe(true);

    invoke.mockResolvedValueOnce({ data: null, error: new Error('Network down') });
    const undo = await undoApprovedWrite({ nonprofitId: 'np1', auditRecordId: 'a1' });
    expect(undo).toEqual({ ok: false, reason: 'transport_error', message: 'Network down' });
  });
});
