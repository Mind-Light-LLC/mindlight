import { describe, expect, it } from 'vitest';
import { groupPhilLiveToolRuns } from './philLiveToolRuns';
import type { PhilLiveToolStep } from './philLiveToolSteps';

/** Build a step with sane defaults so each test only states what matters. */
const step = (
  over: Partial<PhilLiveToolStep> & { toolInvocationId: string },
): PhilLiveToolStep => ({
  toolName: 'list_open_grants',
  label: 'checking your grants',
  status: 'done',
  toolClass: 'read',
  ok: true,
  ...over,
});

describe('groupPhilLiveToolRuns', () => {
  it('returns [] for empty input', () => {
    expect(groupPhilLiveToolRuns([])).toEqual([]);
  });

  it('groups a lone step into a single run', () => {
    const runs = groupPhilLiveToolRuns([step({ toolInvocationId: 'a', toolName: 'get_program' })]);
    expect(runs).toHaveLength(1);
    expect(runs[0].stepCount).toBe(1);
    expect(runs[0].name).toBe('get program');
    expect(runs[0].id).toBe('run-a');
    expect(runs[0].skillAnchored).toBe(false);
  });

  it('folds contiguous same-tool-name steps into one run', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors' }),
      step({ toolInvocationId: 'b', toolName: 'list_donors' }),
      step({ toolInvocationId: 'c', toolName: 'list_donors' }),
    ]);
    expect(runs).toHaveLength(1);
    expect(runs[0].stepCount).toBe(3);
    expect(runs[0].name).toBe('list donors');
  });

  it('splits contiguous spans of different tool names into separate runs', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors' }),
      step({ toolInvocationId: 'b', toolName: 'get_burn_summary' }),
    ]);
    expect(runs).toHaveLength(2);
    expect(runs.map((r) => r.name)).toEqual(['list donors', 'get burn summary']);
  });

  it('opens a run at a skill boundary and absorbs the following read steps', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 's', toolName: 'donor_segmentation', toolClass: 'skill' }),
      step({ toolInvocationId: 'a', toolName: 'list_donors' }),
      step({ toolInvocationId: 'b', toolName: 'get_burn_summary' }),
    ]);
    expect(runs).toHaveLength(1);
    expect(runs[0].name).toBe('donor segmentation');
    expect(runs[0].stepCount).toBe(3);
    expect(runs[0].skillAnchored).toBe(true);
  });

  it('starts a new run at each skill boundary', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 's1', toolName: 'donor_segmentation', toolClass: 'skill' }),
      step({ toolInvocationId: 'a', toolName: 'list_donors' }),
      step({ toolInvocationId: 's2', toolName: 'grant_writing_playbook', toolClass: 'skill' }),
      step({ toolInvocationId: 'b', toolName: 'list_open_grants' }),
    ]);
    expect(runs).toHaveLength(2);
    expect(runs[0].name).toBe('donor segmentation');
    expect(runs[0].stepCount).toBe(2);
    expect(runs[1].name).toBe('grant writing playbook');
    expect(runs[1].stepCount).toBe(2);
  });

  it('reports running when any member step is still running', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors', status: 'done' }),
      step({ toolInvocationId: 'b', toolName: 'list_donors', status: 'running' }),
    ]);
    expect(runs[0].status).toBe('running');
  });

  it('reports error when a member step failed and none are running', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors', ok: true }),
      step({ toolInvocationId: 'b', toolName: 'list_donors', ok: false }),
    ]);
    expect(runs[0].status).toBe('error');
  });

  it('reports done when every member step succeeded', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors', ok: true }),
      step({ toolInvocationId: 'b', toolName: 'list_donors', ok: true }),
    ]);
    expect(runs[0].status).toBe('done');
  });

  it('prioritizes running over error in the aggregate status', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors', ok: false, status: 'done' }),
      step({ toolInvocationId: 'b', toolName: 'list_donors', status: 'running' }),
    ]);
    expect(runs[0].status).toBe('running');
  });

  it('sums reported latencies and omits duration when none reported one', () => {
    const withDurations = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors', durationMs: 120 }),
      step({ toolInvocationId: 'b', toolName: 'list_donors', durationMs: 80 }),
    ]);
    expect(withDurations[0].durationMs).toBe(200);

    const withoutDurations = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors' }),
    ]);
    expect(withoutDurations[0].durationMs).toBeUndefined();
  });

  it('preserves order and assigns every step to exactly one run', () => {
    const runs = groupPhilLiveToolRuns([
      step({ toolInvocationId: 'a', toolName: 'list_donors' }),
      step({ toolInvocationId: 'b', toolName: 'get_burn_summary' }),
      step({ toolInvocationId: 'c', toolName: 'get_burn_summary' }),
    ]);
    const flattened = runs.flatMap((r) => r.steps.map((s) => s.toolInvocationId));
    expect(flattened).toEqual(['a', 'b', 'c']);
  });
});
