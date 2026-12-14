// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const philApproveStagedWrite = vi.hoisted(() => vi.fn());
const flags = vi.hoisted(() => ({ receipts: false }));

vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  intelligenceApi: { philApproveStagedWrite },
}));
vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => key === 'phil.action_receipts' && flags.receipts,
}));

import { useLamTaskActionRunner } from './useLamTaskActionRunner';

const identity = {
  nonprofitId: 'np1',
  userId: 'u1',
  userEmail: null,
  userName: null,
  conversationId: 'c1',
  messages: [],
};

const request = {
  writeAction: 'event-create',
  stagedActionId: 'run:r1:0:event-create',
  payload: { name: 'Brunch' },
  conversationId: 'c1',
  runId: 'r1',
};

describe('useLamTaskActionRunner approveWrite (phil.action_receipts)', () => {
  beforeEach(() => {
    philApproveStagedWrite.mockReset();
    flags.receipts = false;
  });

  it('flag off: the runner gets no approveWrite, so writes stay blocked as on main', () => {
    const { result } = renderHook(() => useLamTaskActionRunner(identity));
    const deps = result.current.buildDeps('r1', null);
    expect(deps).not.toBeNull();
    expect(deps).not.toHaveProperty('approveWrite');
  });

  it('flag on: approveWrite binds the workspace and asks the server once per staged action', async () => {
    flags.receipts = true;
    philApproveStagedWrite.mockResolvedValue({ ok: true, receipt: { auditId: 'e7a2c0d1' } });
    const { result } = renderHook(() => useLamTaskActionRunner(identity));
    const approveWrite = result.current.buildDeps('r1', null)?.approveWrite;
    expect(approveWrite).toBeTypeOf('function');

    const first = await approveWrite?.(request);
    const second = await approveWrite?.(request);
    expect(first).toEqual(second);
    expect(philApproveStagedWrite).toHaveBeenCalledTimes(1);
    expect(philApproveStagedWrite).toHaveBeenCalledWith({ ...request, nonprofitId: 'np1' });
  });

  it('flag on: a refusal is not remembered, so a retry asks the server again', async () => {
    flags.receipts = true;
    philApproveStagedWrite.mockResolvedValue({ ok: false, reason: 'check_failed', message: 'x' });
    const { result } = renderHook(() => useLamTaskActionRunner(identity));
    const approveWrite = result.current.buildDeps('r1', null)?.approveWrite;
    await approveWrite?.(request);
    await approveWrite?.(request);
    expect(philApproveStagedWrite).toHaveBeenCalledTimes(2);
  });
});
