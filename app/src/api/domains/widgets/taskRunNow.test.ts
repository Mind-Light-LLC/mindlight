import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('../../client', () => ({ api: { supabase: { functions: { invoke } } } }));

import { taskRunNowApi } from './taskRunNow';

const refusal = (code: string) => ({
  data: null,
  error: { message: 'non-2xx', context: new Response(JSON.stringify({ ok: false, error: code })) },
});

beforeEach(() => invoke.mockReset());

describe('taskRunNowApi', () => {
  it('sends the install id and reads a queued run as success', async () => {
    invoke.mockResolvedValue({ data: { ok: true, status: 'queued' }, error: null });
    expect(await taskRunNowApi.runNow('inst-1')).toEqual({ error: null });
    expect(invoke).toHaveBeenCalledWith('task-run-now', { body: { installId: 'inst-1' } });
  });

  it('starts a schedule with the org id only', async () => {
    invoke.mockResolvedValue({ data: { ok: true, scheduleStarted: true }, error: null });
    expect(await taskRunNowApi.startSchedule('org-a')).toEqual({ error: null });
    expect(invoke).toHaveBeenCalledWith('task-run-now', {
      body: { nonprofitId: 'org-a', startSchedule: true },
    });
  });

  it('turns each refusal into a sentence a person can act on', async () => {
    invoke.mockResolvedValue(refusal('widgets_off'));
    expect((await taskRunNowApi.runNow('inst-1')).error).toBe(
      'tasks are not turned on for this organization yet.',
    );
    invoke.mockResolvedValue(refusal('not_a_member'));
    expect((await taskRunNowApi.runNow('inst-1')).error).toBe(
      'only people on this team can run its tasks.',
    );
  });

  it('never reads an unknown answer as success', async () => {
    invoke.mockResolvedValue(refusal('something_new'));
    expect((await taskRunNowApi.runNow('inst-1')).error).toMatch(/Nothing was run/);
    invoke.mockResolvedValue({ data: { ok: false }, error: null });
    expect((await taskRunNowApi.runNow('inst-1')).error).toMatch(/Nothing was run/);
  });

  it('says nothing ran when the refusal body cannot be read', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'non-2xx', context: new Response('not json') },
    });
    expect((await taskRunNowApi.runNow('inst-1')).error).toMatch(/Nothing was run/);
  });
});
