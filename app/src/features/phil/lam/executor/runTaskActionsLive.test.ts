import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { assistantActions } from '@api';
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

describe('runTaskActionsLive', () => {
  let executeSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    executeSpy = vi.spyOn(assistantActions, 'execute').mockResolvedValue({
      success: true,
      data: [],
      message: 'ok',
    });
  });

  afterEach(() => {
    executeSpy.mockRestore();
  });

  it('returns validation error receipt when batch is invalid', async () => {
    const receipt = await runTaskActionsLive([{ bad: true }], {
      mode: 'apply_plan',
      explicitUserConfirmed: true,
      deps: baseDeps(),
    });
    expect(receipt.v).toBe(2);
    expect(receipt.steps[0]?.status).toBe('error');
    expect(receipt.steps[0]?.actionKind).toBe('validation');
  });

  it('apply_plan skips all steps without explicitUserConfirmed', async () => {
    const deps = baseDeps();
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Go',
          actionKind: 'navigate',
          target: 'programs',
          args: {},
          risk: 'read_only',
        },
      ],
      { mode: 'apply_plan', explicitUserConfirmed: false, deps },
    );
    expect(receipt.steps[0]?.status).toBe('skipped');
    expect(receipt.steps[0]?.detail).toBe('requires_apply_plan_confirmation');
    expect(deps.navigate).not.toHaveBeenCalled();
  });

  it('apply_plan with confirmation dispatches navigate', async () => {
    const deps = baseDeps();
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Go',
          actionKind: 'navigate',
          target: 'programs',
          args: {},
          risk: 'read_only',
        },
      ],
      { mode: 'apply_plan', explicitUserConfirmed: true, deps },
    );
    expect(receipt.steps[0]?.status).toBe('ok');
    expect(deps.navigate).toHaveBeenCalledWith('programs', 'Go');
  });

  it('blocks navigate when canNavigate returns false', async () => {
    const deps = {
      ...baseDeps(),
      canNavigate: () => false,
    };
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Go',
          actionKind: 'navigate',
          target: 'programs',
          args: {},
          risk: 'read_only',
        },
      ],
      { mode: 'apply_plan', explicitUserConfirmed: true, deps },
    );
    expect(receipt.steps[0]?.status).toBe('blocked');
    expect(deps.navigate).not.toHaveBeenCalled();
  });

  it('auto_safe_only skips non-auto-safe assistant_action', async () => {
    const deps = baseDeps();
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'List',
          actionKind: 'assistant_action',
          target: 'team-list',
          args: {},
          risk: 'draft',
        },
      ],
      { mode: 'auto_safe_only', deps },
    );
    expect(receipt.steps[0]?.detail).toBe('auto_safe_only_mode');
    expect(executeSpy).not.toHaveBeenCalled();
  });

  it('executes allowlisted team-list with fromAiToolSuggestion', async () => {
    const deps = baseDeps();
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'List team',
          actionKind: 'assistant_action',
          target: 'team-list',
          args: {},
          risk: 'draft',
        },
      ],
      { mode: 'apply_plan', explicitUserConfirmed: true, deps },
    );
    expect(receipt.steps[0]?.status).toBe('ok');
    expect(executeSpy).toHaveBeenCalledWith(
      'team-list',
      {},
      'np-test',
      expect.objectContaining({
        assistantRunId: 'run-1',
        assistantKey: 'phil',
      }),
      { fromAiToolSuggestion: true },
    );
  });

  it('blocks WRITE_ACTIONS assistant handlers', async () => {
    const deps = baseDeps();
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Create',
          actionKind: 'assistant_action',
          target: 'program-create',
          args: {},
          risk: 'commits_on_approve',
        },
      ],
      { mode: 'apply_plan', explicitUserConfirmed: true, deps },
    );
    expect(receipt.steps[0]?.status).toBe('blocked');
    expect(receipt.steps[0]?.detail).toBe('write_action_not_executed_v1');
    expect(executeSpy).not.toHaveBeenCalled();
  });

  it('fetch_context conversation_summary records ok when dep returns text', async () => {
    const deps = {
      ...baseDeps(),
      fetchConversationSummary: vi.fn().mockResolvedValue('hello'),
    };
    const receipt = await runTaskActionsLive(
      [
        {
          taskActionVersion: 1,
          stepIndex: 0,
          intent: 'Summarize',
          actionKind: 'fetch_context',
          target: 'conversation_summary',
          args: {},
          risk: 'read_only',
        },
      ],
      { mode: 'apply_plan', explicitUserConfirmed: true, deps },
    );
    expect(receipt.steps[0]?.status).toBe('ok');
    expect(receipt.steps[0]?.detail).toBe('chars_5');
    expect(deps.fetchConversationSummary).toHaveBeenCalled();
  });

  // navigate_only is the unflagged floor. Phil's navigate_user tool description
  // makes him announce the destination, so the runtime has to honor it with no
  // client flag set, while everything else stays behind the flag.
  describe('navigate_only mode', () => {
    it('dispatches a navigate with no flag and no explicit confirmation', async () => {
      const deps = baseDeps();
      const receipt = await runTaskActionsLive(
        [
          {
            taskActionVersion: 1,
            stepIndex: 0,
            intent: 'Go',
            actionKind: 'navigate',
            target: 'programs',
            args: {},
            risk: 'read_only',
          },
        ],
        { mode: 'navigate_only', deps },
      );
      expect(receipt.steps[0]?.status).toBe('ok');
      expect(receipt.steps[0]?.detail).toBe('dispatched_navigate');
      expect(deps.navigate).toHaveBeenCalledWith('programs', 'Go');
    });

    it('skips fetch_context, which is auto-safe but was never promised to the user', async () => {
      const deps = { ...baseDeps(), fetchConversationSummary: vi.fn() };
      const receipt = await runTaskActionsLive(
        [
          {
            taskActionVersion: 1,
            stepIndex: 0,
            intent: 'Summarize',
            actionKind: 'fetch_context',
            target: 'conversation_summary',
            args: {},
            risk: 'read_only',
          },
        ],
        { mode: 'navigate_only', deps },
      );
      expect(receipt.steps[0]?.status).toBe('skipped');
      expect(receipt.steps[0]?.detail).toBe('navigate_only_mode');
      expect(deps.fetchConversationSummary).not.toHaveBeenCalled();
    });

    it('still blocks a navigate the workspace allowlist rejects', async () => {
      const deps = { ...baseDeps(), canNavigate: (target: string) => target === 'grants' };
      const receipt = await runTaskActionsLive(
        [
          {
            taskActionVersion: 1,
            stepIndex: 0,
            intent: 'Go',
            actionKind: 'navigate',
            target: 'programs',
            args: {},
            risk: 'read_only',
          },
        ],
        { mode: 'navigate_only', deps },
      );
      expect(receipt.steps[0]?.status).toBe('blocked');
      expect(receipt.steps[0]?.detail).toBe('navigate_not_allowed_for_workspace');
      expect(deps.navigate).not.toHaveBeenCalled();
    });

    it('does not execute an assistant_action, committing or otherwise', async () => {
      const deps = baseDeps();
      const receipt = await runTaskActionsLive(
        [
          {
            taskActionVersion: 1,
            stepIndex: 0,
            intent: 'Create',
            actionKind: 'assistant_action',
            target: 'program-create',
            args: {},
            risk: 'commits_on_approve',
          },
        ],
        { mode: 'navigate_only', deps },
      );
      expect(receipt.steps[0]?.status).toBe('skipped');
      expect(receipt.steps[0]?.detail).toBe('navigate_only_mode');
      expect(executeSpy).not.toHaveBeenCalled();
    });

    it('runs the navigate and skips its write siblings in one batch', async () => {
      const deps = baseDeps();
      const receipt = await runTaskActionsLive(
        [
          {
            taskActionVersion: 1,
            stepIndex: 0,
            intent: 'Create',
            actionKind: 'assistant_action',
            target: 'program-create',
            args: {},
            risk: 'commits_on_approve',
          },
          {
            taskActionVersion: 1,
            stepIndex: 1,
            intent: 'Go',
            actionKind: 'navigate',
            target: 'programs',
            args: {},
            risk: 'read_only',
          },
        ],
        { mode: 'navigate_only', deps },
      );
      expect(receipt.steps[0]?.status).toBe('skipped');
      expect(receipt.steps[1]?.status).toBe('ok');
      expect(deps.navigate).toHaveBeenCalledTimes(1);
      expect(executeSpy).not.toHaveBeenCalled();
    });
  });
});
