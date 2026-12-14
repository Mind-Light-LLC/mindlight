import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('../client', () => ({ api: { supabase: { functions: { invoke } } } }));

import {
  AGENT_TASK_START_FUNCTION,
  startAgentTask,
  type AgentTaskStartRequest,
} from './agentTaskStart';

const REQUEST: AgentTaskStartRequest = {
  nonprofitId: ' np-1 ',
  title: 'Draft three grant reports',
  kind: 'grant_reports',
  steps: ['Read', 'Draft'],
  estimatedMinutes: 20,
  instructions: 'Use the Q3 numbers.',
  allowedActions: ['draft_report'],
  notify: ['email', 'inbox', 'email'],
  clientKey: 'bt-abc',
};

const refusal = (code: string) => ({
  data: null,
  error: { message: 'non-2xx', context: new Response(JSON.stringify({ ok: false, error: code })) },
});

beforeEach(() => invoke.mockReset());

describe('startAgentTask', () => {
  it('sends the reviewed plan with inbox first and reads the task id', async () => {
    invoke.mockResolvedValue({ data: { ok: true, taskId: 't-1' }, error: null });
    expect(await startAgentTask(REQUEST)).toEqual({ taskId: 't-1', error: null });
    expect(invoke).toHaveBeenCalledWith(AGENT_TASK_START_FUNCTION, {
      body: { ...REQUEST, nonprofitId: 'np-1', notify: ['inbox', 'email'] },
    });
  });

  it('accepts the task id in the other shapes the function may answer with', async () => {
    invoke.mockResolvedValue({ data: { task_id: 't-2' }, error: null });
    expect((await startAgentTask(REQUEST)).taskId).toBe('t-2');
    invoke.mockResolvedValue({ data: { task: { id: 't-3' } }, error: null });
    expect((await startAgentTask(REQUEST)).taskId).toBe('t-3');
  });

  it('turns each refusal into a sentence and never claims a start', async () => {
    invoke.mockResolvedValue(refusal('agent_tasks_off'));
    expect(await startAgentTask(REQUEST)).toEqual({
      taskId: null,
      error: 'Background tasks are not turned on for this organization yet.',
    });
    invoke.mockResolvedValue(refusal('action_not_allowed'));
    expect((await startAgentTask(REQUEST)).error).toMatch(/Nothing was started/);
    invoke.mockResolvedValue(refusal('something_new'));
    expect((await startAgentTask(REQUEST)).error).toBe(
      'Something went wrong on our side. Nothing was started.',
    );
  });

  it('fails safe on a missing org, a thrown call or an answer with no id', async () => {
    expect((await startAgentTask({ ...REQUEST, nonprofitId: ' ' })).taskId).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
    invoke.mockRejectedValue(new Error('offline'));
    expect((await startAgentTask(REQUEST)).taskId).toBeNull();
    invoke.mockResolvedValue({ data: { ok: false, taskId: 't-9' }, error: null });
    expect((await startAgentTask(REQUEST)).taskId).toBeNull();
  });
});
