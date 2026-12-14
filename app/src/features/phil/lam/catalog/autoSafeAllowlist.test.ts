import { describe, expect, it } from 'vitest';
import {
  isAlwaysExecutableTaskAction,
  isAutoSafeTaskAction,
  rawTaskActionsNeedExecuteFlag,
} from './autoSafeAllowlist';
import type { TaskActionV1 } from '../schema/taskActionTypes';

function makeAction(overrides: Partial<TaskActionV1>): TaskActionV1 {
  return {
    taskActionVersion: 1,
    stepIndex: 0,
    intent: 'Test step',
    actionKind: 'navigate',
    target: 'grants',
    args: {},
    risk: 'read_only',
    ...overrides,
  };
}

describe('autoSafeAllowlist', () => {
  it('marks read_only navigate and fetch_context as auto-safe', () => {
    expect(isAutoSafeTaskAction(makeAction({ actionKind: 'navigate', risk: 'read_only' }))).toBe(
      true,
    );
    expect(
      isAutoSafeTaskAction(
        makeAction({
          actionKind: 'fetch_context',
          target: 'conversation_summary',
          risk: 'read_only',
        }),
      ),
    ).toBe(true);
  });

  it('marks allowlisted open_modal targets with draft or read_only risk as auto-safe', () => {
    expect(
      isAutoSafeTaskAction(
        makeAction({
          actionKind: 'open_modal',
          target: 'program_work_builder',
          risk: 'draft',
        }),
      ),
    ).toBe(true);
    expect(
      isAutoSafeTaskAction(
        makeAction({
          actionKind: 'open_modal',
          target: 'domain_intake',
          risk: 'read_only',
        }),
      ),
    ).toBe(true);
    expect(
      isAutoSafeTaskAction(
        makeAction({
          actionKind: 'open_modal',
          target: 'unknown_modal',
          risk: 'draft',
        }),
      ),
    ).toBe(false);
    expect(
      isAutoSafeTaskAction(
        makeAction({
          actionKind: 'open_modal',
          target: 'domain_intake',
          risk: 'commits_on_approve',
        }),
      ),
    ).toBe(false);
  });

  it('rejects assistant_action and form_patch from auto-safe execution', () => {
    expect(
      isAutoSafeTaskAction(
        makeAction({
          actionKind: 'assistant_action',
          target: 'team-list',
          risk: 'draft',
        }),
      ),
    ).toBe(false);
    expect(
      isAutoSafeTaskAction(
        makeAction({
          actionKind: 'form_patch',
          target: 'domain_intake',
          risk: 'draft',
        }),
      ),
    ).toBe(false);
  });

  it('keeps isAlwaysExecutableTaskAction and rawTaskActionsNeedExecuteFlag scoped to navigate', () => {
    expect(
      isAlwaysExecutableTaskAction(makeAction({ actionKind: 'navigate', risk: 'read_only' })),
    ).toBe(true);
    expect(
      isAlwaysExecutableTaskAction(
        makeAction({ actionKind: 'open_modal', target: 'domain_intake', risk: 'draft' }),
      ),
    ).toBe(false);

    expect(rawTaskActionsNeedExecuteFlag([{ actionKind: 'navigate', risk: 'read_only' }])).toBe(
      false,
    );
    expect(rawTaskActionsNeedExecuteFlag([{ actionKind: 'open_modal', risk: 'draft' }])).toBe(true);
  });
});
