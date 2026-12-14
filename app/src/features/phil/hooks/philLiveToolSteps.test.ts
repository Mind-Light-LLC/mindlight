import { describe, expect, it } from 'vitest';
import {
  applyToolEndFrame,
  applyToolStartFrame,
  friendlyToolLabel,
  reduceLiveToolStepFrame,
  type PhilLiveToolStep,
} from './philLiveToolSteps';
import type { PhilNdjsonProgressFrame } from '../../../api/domains/intelligence/philNdjsonFrames';

const startFrame = (payload: Record<string, unknown>): PhilNdjsonProgressFrame => ({
  type: 'tool_start',
  payload,
});
const endFrame = (payload: Record<string, unknown>): PhilNdjsonProgressFrame => ({
  type: 'tool_end',
  payload,
});
const modelUpdateFrame = (payload: Record<string, unknown>): PhilNdjsonProgressFrame => ({
  type: 'model_update',
  payload,
});

describe('friendlyToolLabel', () => {
  it('maps known tools to friendly copy', () => {
    expect(friendlyToolLabel('list_open_grants')).toBe('Checking your open grants');
    expect(friendlyToolLabel('get_burn_summary')).toBe('Checking your monthly spending');
  });

  it('does not show an unmapped tool name', () => {
    expect(friendlyToolLabel('get_widget_status')).toBe('Checking your records');
  });

  it('never returns empty for a blank tool name', () => {
    expect(friendlyToolLabel('')).toBe('Working');
  });
});

describe('applyToolStartFrame', () => {
  it('appends a running row with a friendly label', () => {
    const next = applyToolStartFrame([], {
      toolName: 'list_open_grants',
      stepIndex: 0,
      toolInvocationId: 'turn-0',
    });
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({
      toolInvocationId: 'turn-0',
      toolName: 'list_open_grants',
      label: 'Checking your open grants',
      status: 'running',
      toolClass: 'read',
    });
  });

  it('derives the tool class from the tool name (read / action / skill)', () => {
    const read = applyToolStartFrame([], { toolName: 'list_open_grants', toolInvocationId: 'r' });
    expect(read[0].toolClass).toBe('read');
    const action = applyToolStartFrame([], { toolName: 'create_event', toolInvocationId: 'a' });
    expect(action[0].toolClass).toBe('action');
    const skill = applyToolStartFrame([], { toolName: 'run_skill', toolInvocationId: 's' });
    expect(skill[0].toolClass).toBe('skill');
  });

  it('honors an explicit toolClass on the payload over the name derivation', () => {
    // `list_open_grants` would derive `read`, but the Edge-provided class wins.
    const next = applyToolStartFrame([], {
      toolName: 'list_open_grants',
      toolInvocationId: 'override',
      toolClass: 'skill',
    });
    expect(next[0].toolClass).toBe('skill');
  });

  it('falls back to read for an unmapped name with no payload class', () => {
    const next = applyToolStartFrame([], { toolName: 'frobnicate_widget', toolInvocationId: 'u' });
    expect(next[0].toolClass).toBe('read');
  });

  it('ignores a duplicate toolInvocationId', () => {
    const first = applyToolStartFrame([], { toolName: 'list_open_grants', toolInvocationId: 'a' });
    const second = applyToolStartFrame(first, {
      toolName: 'list_open_grants',
      toolInvocationId: 'a',
    });
    expect(second).toBe(first);
  });

  it('ignores a frame missing required fields', () => {
    const steps: PhilLiveToolStep[] = [];
    expect(applyToolStartFrame(steps, { toolName: 'x' })).toBe(steps);
    expect(applyToolStartFrame(steps, { toolInvocationId: 'x' })).toBe(steps);
  });
});

describe('applyToolEndFrame', () => {
  it('marks the matching row done with ok + durationMs', () => {
    const started = applyToolStartFrame([], {
      toolName: 'get_burn_summary',
      toolInvocationId: 'b',
    });
    const ended = applyToolEndFrame(started, {
      toolInvocationId: 'b',
      traceRow: { tool: 'get_burn_summary', ok: true, durationMs: 180 },
    });
    expect(ended[0]).toMatchObject({ status: 'done', ok: true, durationMs: 180 });
  });

  it('carries a failure outcome through', () => {
    const started = applyToolStartFrame([], {
      toolName: 'list_open_grants',
      toolInvocationId: 'c',
    });
    const ended = applyToolEndFrame(started, {
      toolInvocationId: 'c',
      traceRow: { tool: 'list_open_grants', ok: false },
    });
    expect(ended[0]).toMatchObject({ status: 'done', ok: false });
  });

  it('synthesizes a done row when no tool_start was seen', () => {
    const ended = applyToolEndFrame([], {
      toolInvocationId: 'orphan',
      traceRow: { tool: 'list_programs', ok: true, durationMs: 42 },
    });
    expect(ended).toHaveLength(1);
    expect(ended[0]).toMatchObject({
      toolInvocationId: 'orphan',
      label: 'Reviewing your programs',
      status: 'done',
      durationMs: 42,
    });
  });
});

/**
 * Slice D provenance. The Edge has put an additive `surface` field on
 * `tool_start` and on `tool_end`'s `traceRow` since Slice D, naming the
 * dashboard tab the read consulted; nothing on the client read it until
 * 2026-09-04. These pin the parse, including the two shapes that must NOT
 * produce a label: a tool outside the closed map (key omitted) and a malformed
 * value.
 */
describe('surface provenance', () => {
  it('carries the surface from a tool_start payload', () => {
    const steps = applyToolStartFrame([], {
      toolInvocationId: 's-0',
      toolName: 'list_top_donors',
      surface: 'Donors',
    });
    expect(steps[0].surface).toBe('Donors');
  });

  it('omits surface for a tool outside the closed map', () => {
    const steps = applyToolStartFrame([], {
      toolInvocationId: 's-0',
      toolName: 'read_grant_writing_skill',
    });
    expect(steps[0].surface).toBeUndefined();
    expect('surface' in steps[0]).toBe(false);
  });

  it('ignores a non-string surface rather than rendering a guess', () => {
    const steps = applyToolStartFrame([], {
      toolInvocationId: 's-0',
      toolName: 'list_top_donors',
      surface: { tab: 'Donors' },
    });
    expect(steps[0].surface).toBeUndefined();
  });

  it('backfills the surface from tool_end when tool_start carried none', () => {
    const started = applyToolStartFrame([], {
      toolInvocationId: 's-0',
      toolName: 'get_burn_summary',
    });
    expect(started[0].surface).toBeUndefined();
    const ended = applyToolEndFrame(started, {
      toolInvocationId: 's-0',
      traceRow: { tool: 'get_burn_summary', ok: true, surface: 'Finance' },
    });
    expect(ended[0].surface).toBe('Finance');
  });

  it('never lets a malformed tool_end blank a surface tool_start proved', () => {
    const started = applyToolStartFrame([], {
      toolInvocationId: 's-0',
      toolName: 'list_top_donors',
      surface: 'Donors',
    });
    const ended = applyToolEndFrame(started, {
      toolInvocationId: 's-0',
      traceRow: { tool: 'list_top_donors', ok: true },
    });
    expect(ended[0].surface).toBe('Donors');
  });

  it('carries the surface onto a synthesized row when no tool_start was seen', () => {
    const steps = applyToolEndFrame([], {
      toolInvocationId: 's-9',
      traceRow: { tool: 'list_recent_donations', ok: true, surface: 'Donors' },
    });
    expect(steps[0].surface).toBe('Donors');
    expect(steps[0].status).toBe('done');
  });
});

describe('reduceLiveToolStepFrame', () => {
  it('routes tool_start / tool_end and ignores plan / step frames (additive)', () => {
    const afterStart = reduceLiveToolStepFrame(
      [],
      startFrame({ toolName: 'list_events', toolInvocationId: 'e1' }),
    );
    expect(afterStart).toHaveLength(1);

    const afterEnd = reduceLiveToolStepFrame(
      afterStart,
      endFrame({
        toolInvocationId: 'e1',
        traceRow: { tool: 'list_events', ok: true, durationMs: 12 },
      }),
    );
    expect(afterEnd[0]).toMatchObject({ status: 'done', durationMs: 12 });

    const planFrame: PhilNdjsonProgressFrame = { type: 'plan_v1', payload: { planId: 'p' } };
    expect(reduceLiveToolStepFrame(afterEnd, planFrame)).toBe(afterEnd);

    const stepFrame: PhilNdjsonProgressFrame = { type: 'step_v1', payload: { planId: 'p' } };
    expect(reduceLiveToolStepFrame(afterEnd, stepFrame)).toBe(afterEnd);
  });

  it('ignores empty or whitespace-only model_update frames without allocating', () => {
    const existing: PhilLiveToolStep[] = [];
    expect(reduceLiveToolStepFrame(existing, modelUpdateFrame({ round: 1, text: '   ' }))).toBe(
      existing,
    );
    expect(reduceLiveToolStepFrame(existing, modelUpdateFrame({ round: 1 }))).toBe(existing);
  });

  it('upserts streaming model_update deltas in place by round and settles on streaming: false', () => {
    let steps: PhilLiveToolStep[] = [];
    steps = reduceLiveToolStepFrame(
      steps,
      startFrame({ toolInvocationId: 't1', toolName: 'grants_list_grants' }),
    );
    steps = reduceLiveToolStepFrame(
      steps,
      endFrame({ toolInvocationId: 't1', toolName: 'grants_list_grants', ok: true }),
    );

    steps = reduceLiveToolStepFrame(
      steps,
      modelUpdateFrame({
        round: 1,
        text: '  Reviewing active grant deadlines ',
        streaming: true,
      }),
    );
    expect(steps).toHaveLength(2);
    expect(steps[1]).toMatchObject({
      toolInvocationId: 'model_update_r1',
      toolName: 'model_update',
      toolClass: 'read',
      kind: 'interpretation',
      status: 'running',
      ok: undefined,
      label: 'Reviewing active grant deadlines',
      progressNote: 'Reviewing active grant deadlines',
      round: 1,
      progressStreaming: true,
      durationMs: undefined,
    });

    // Second tool starts after round 1 interpretation begins.
    steps = reduceLiveToolStepFrame(
      steps,
      startFrame({ toolInvocationId: 't2', toolName: 'grant_obligations_list' }),
    );
    // Round 1 settles in place at index 1 rather than moving to the end.
    steps = reduceLiveToolStepFrame(
      steps,
      modelUpdateFrame({
        round: 1,
        text: 'Reviewing active grant deadlines and reporting dates.',
        streaming: false,
        elapsedMs: 310,
      }),
    );

    expect(steps.map((s) => s.toolInvocationId)).toEqual(['t1', 'model_update_r1', 't2']);
    expect(steps[1]).toMatchObject({
      toolInvocationId: 'model_update_r1',
      kind: 'interpretation',
      status: 'done',
      ok: true,
      label: 'Reviewing active grant deadlines and reporting dates.',
      progressNote: 'Reviewing active grant deadlines and reporting dates.',
      round: 1,
      progressStreaming: false,
      durationMs: 310,
    });
  });

  it('defaults non-finite or omitted round to 0 and ignores negative elapsedMs', () => {
    const steps = reduceLiveToolStepFrame(
      [],
      modelUpdateFrame({
        round: Number.NaN,
        text: 'Checking donor records',
        streaming: false,
        elapsedMs: -50,
      }),
    );
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({
      toolInvocationId: 'model_update_r0',
      round: 0,
      status: 'done',
      ok: true,
      progressStreaming: false,
      durationMs: undefined,
    });
  });
});
