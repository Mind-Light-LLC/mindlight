import { describe, expect, it } from 'vitest';
import { validateTaskAction } from './validateTaskAction';

describe('validateTaskAction', () => {
  it('accepts a minimal valid navigate action', () => {
    const out = validateTaskAction({
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Open Programs workspace',
      actionKind: 'navigate',
      target: 'programs',
      args: {},
      risk: 'read_only',
    });
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.action.target).toBe('programs');
    }
  });

  it('rejects assistant_action with unknown target', () => {
    const out = validateTaskAction({
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Create thing',
      actionKind: 'assistant_action',
      target: 'not-a-real-action',
      args: {},
      risk: 'commits_on_approve',
    });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.errors.some((e) => e.includes('no handler'))).toBe(true);
    }
  });

  it('rejects risk weaker than required for a write assistant action', () => {
    const out = validateTaskAction({
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Create program',
      target: 'program-create',
      actionKind: 'assistant_action',
      args: {},
      risk: 'read_only',
    });
    expect(out.ok).toBe(false);
  });

  it('accepts form_patch with args.patch', () => {
    const out = validateTaskAction({
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Fill builder',
      actionKind: 'form_patch',
      target: 'program_work_builder',
      args: { patch: { title: 'Summer literacy' } },
      risk: 'draft',
    });
    expect(out.ok).toBe(true);
  });

  it('rejects form_patch without patch payload', () => {
    const out = validateTaskAction({
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Fill builder',
      actionKind: 'form_patch',
      target: 'program_work_builder',
      args: {},
      risk: 'draft',
    });
    expect(out.ok).toBe(false);
  });

  it('accepts fetch_context conversation_summary', () => {
    const out = validateTaskAction({
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Recall thread',
      actionKind: 'fetch_context',
      target: 'conversation_summary',
      args: { maxChars: 4000 },
      risk: 'read_only',
    });
    expect(out.ok).toBe(true);
  });

  it('rejects fetch_context navigation_context with extra args', () => {
    const out = validateTaskAction({
      taskActionVersion: 1,
      stepIndex: 0,
      intent: 'Routes',
      actionKind: 'fetch_context',
      target: 'navigation_context',
      args: { extra: 1 },
      risk: 'read_only',
    });
    expect(out.ok).toBe(false);
  });

  it('accepts stage_monitor_commit and retire_monitor_commit only at commits_on_approve', () => {
    for (const target of ['stage_monitor_commit', 'retire_monitor_commit']) {
      const ok = validateTaskAction({
        taskActionVersion: 1,
        stepIndex: 0,
        intent: `Stage ${target}`,
        actionKind: 'assistant_action',
        target,
        args: {},
        risk: 'commits_on_approve',
      });
      expect(ok.ok).toBe(true);

      const weak = validateTaskAction({
        taskActionVersion: 1,
        stepIndex: 0,
        intent: `Stage ${target}`,
        actionKind: 'assistant_action',
        target,
        args: {},
        risk: 'draft',
      });
      expect(weak.ok).toBe(false);
    }
  });
});
