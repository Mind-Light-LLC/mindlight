import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callsTo, filterValue, queue, resetFake } from './widgetTestClient';

vi.mock('../../client', async () => ({
  api: { supabase: (await import('./widgetTestClient')).fakeSupabase },
}));

import { taskRunsApi } from './taskRunsApi';

const run = {
  id: 'run-1',
  install_id: 'inst-1',
  status: 'delivered',
  level: 'approve',
  result_summary: 'Three thank-you drafts are waiting.',
  result_citations: [{ table: 'donations', id: 'd-1' }],
  counted: true,
  finished_at: '2026-10-08T12:01:00.000Z',
  created_at: '2026-10-08T12:00:00.000Z',
};

beforeEach(resetFake);

describe('latestForInstalls', () => {
  it('returns the newest run per widget and null for one that never ran', async () => {
    queue('task_runs:select', { data: [run], error: null }, { data: [], error: null });
    const res = await taskRunsApi.latestForInstalls(['inst-1', 'inst-2', 'inst-1']);
    expect(res.error).toBeNull();
    expect(res.data?.['inst-1']).toMatchObject({
      runId: 'run-1',
      status: 'delivered',
      counted: true,
      resultSummary: 'Three thank-you drafts are waiting.',
    });
    expect(res.data?.['inst-2']).toBeNull();
    const reads = callsTo('task_runs', 'select');
    expect(reads).toHaveLength(2);
    expect(filterValue(reads[0], 'limit', 'rows')).toBe(1);
  });

  it('refuses an oversized read and a malformed run', async () => {
    const ids = Array.from({ length: 101 }, (_, i) => `inst-${i}`);
    expect((await taskRunsApi.latestForInstalls(ids)).error?.code).toBe('invalid_input');
    queue('task_runs:select', { data: [{ ...run, status: 'done' }], error: null });
    expect((await taskRunsApi.latestForInstalls(['inst-1'])).error?.code).toBe('unexpected_shape');
  });
});

describe('monthlyCountedUnits', () => {
  it('sums counted units this month through taskBankApi', async () => {
    const row = { counted: true, status: 'delivered', created_at: '2026-10-02T00:00:00.000Z' };
    queue('task_runs:select', {
      data: [
        { ...row, units: 1 },
        { ...row, units: 4 },
      ],
      error: null,
    });
    const res = await taskRunsApi.monthlyCountedUnits('org-a', new Date('2026-10-08T12:00:00Z'));
    expect(res.data).toBe(5);
    expect(filterValue(callsTo('task_runs', 'select')[0], 'eq', 'counted')).toBe(true);
  });
});
