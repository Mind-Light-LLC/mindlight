import { describe, expect, it, vi } from 'vitest';
import { runTaskActionsLive } from './runTaskActionsLive';

const baseDeps = () => ({
  nonprofitId: 'np-test',
  auditContext: {
    userId: 'u1',
    conversationId: 'c1',
    taskId: 't1',
    assistantRunId: 'run-1',
    assistantKey: 'phil',
  },
  navigate: vi.fn(),
});

describe('runTaskActionsLive open_modal and open_record execution', () => {
  it('dispatches open_modal in auto_safe_only mode when deps.openModal is provided', async () => {
    const openModal = vi.fn().mockReturnValue(true);
    const deps = { ...baseDeps(), openModal };
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Open program builder',
          actionKind: 'open_modal',
          target: 'program_work_builder',
          args: { name: 'Community Garden' },
          risk: 'draft',
        },
      ],
      { mode: 'auto_safe_only', deps },
    );
    expect(receipt.steps[0]?.status).toBe('ok');
    expect(receipt.steps[0]?.detail).toBe('dispatched_open_modal');
    expect(openModal).toHaveBeenCalledWith(
      'program_work_builder',
      { name: 'Community Garden' },
      'Open program builder',
    );
  });

  it('skips open_modal deterministically when deps.openModal is omitted or returns false', async () => {
    const withoutDep = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Open domain intake',
          actionKind: 'open_modal',
          target: 'domain_intake',
          args: {},
          risk: 'draft',
        },
      ],
      { mode: 'auto_safe_only', deps: baseDeps() },
    );
    expect(withoutDep.steps[0]?.status).toBe('skipped');
    expect(withoutDep.steps[0]?.detail).toBe('no_openModal_dep');

    const unhandled = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Open domain intake',
          actionKind: 'open_modal',
          target: 'domain_intake',
          args: {},
          risk: 'draft',
        },
      ],
      {
        mode: 'auto_safe_only',
        deps: { ...baseDeps(), openModal: vi.fn().mockReturnValue(false) },
      },
    );
    expect(unhandled.steps[0]?.status).toBe('skipped');
    expect(unhandled.steps[0]?.detail).toBe('open_modal_not_handled');
  });

  it('dispatches open_record grant application deep-links via navigate', async () => {
    const deps = baseDeps();
    const target = 'grants:4f1c2a90-8b3e-4d21-9c77-1a5e6b0d2f88';
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Open Hewlett application',
          actionKind: 'navigate',
          target,
          args: { label: 'Open Hewlett application' },
          risk: 'read_only',
        },
      ],
      { mode: 'auto_safe_only', deps },
    );
    expect(receipt.steps[0]?.status).toBe('ok');
    expect(deps.navigate).toHaveBeenCalledWith(target, 'Open Hewlett application');
  });
});
