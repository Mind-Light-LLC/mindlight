import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ filters: [] as Array<[string, unknown, unknown?]> }));
const result = vi.hoisted(() => ({ value: { data: [] as unknown, error: null as unknown } }));

vi.mock('@lib/supabaseClient', () => {
  const query = {
    eq: (c: string, v: unknown) => (calls.filters.push(['eq', c, v]), query),
    is: (c: string, v: unknown) => (calls.filters.push(['is', c, v]), query),
    gte: (c: string, v: unknown) => (calls.filters.push(['gte', c, v]), query),
    order: (c: string, v: unknown) => (calls.filters.push(['order', c, v]), query),
    limit: (n: number) => (calls.filters.push(['limit', n]), query),
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(result.value).then(resolve),
  };
  return {
    supabase: {
      from: (table: string) => {
        calls.filters.push(['from', table]);
        return { select: (cols: string) => (calls.filters.push(['select', cols]), query) };
      },
    },
  };
});

import { listTaskDrafts, toTaskDraftRow } from './taskDraftFeed';

const row = {
  id: 'run-1',
  install_id: 'inst-1',
  result_summary: '  Two restricted funds end within 30 days.  ',
  finished_at: '2026-10-11T19:00:00Z',
  created_at: '2026-10-11T18:59:00Z',
  task_installs: { tab: 'financials', task_templates: { name: 'Flag restricted funds' } },
};

beforeEach(() => {
  calls.filters = [];
  result.value = { data: [], error: null };
});

describe('toTaskDraftRow', () => {
  it('maps a run with its widget name and tab', () => {
    expect(toTaskDraftRow(row)).toEqual({
      runId: 'run-1',
      installId: 'inst-1',
      title: 'Flag restricted funds',
      tab: 'financials',
      draft: 'Two restricted funds end within 30 days.',
      finishedAt: '2026-10-11T19:00:00Z',
    });
  });

  it('reads embeds returned as arrays and names a widget that lost its template', () => {
    const mapped = toTaskDraftRow({
      ...row,
      task_installs: [{ tab: 'donors', task_templates: [] }],
    });
    expect(mapped?.tab).toBe('donors');
    expect(mapped?.title).toBe('A task on your workspace');
  });

  it('drops a run with no draft text or no id, never inventing one', () => {
    expect(toTaskDraftRow({ ...row, result_summary: '   ' })).toBeNull();
    expect(toTaskDraftRow({ ...row, id: null })).toBeNull();
    expect(toTaskDraftRow('nope')).toBeNull();
  });
});

describe('listTaskDrafts', () => {
  it('reads only delivered Suggest runs for the org in the last 14 days', async () => {
    result.value = { data: [row, { ...row, id: 'run-2', result_summary: null }], error: null };
    const res = await listTaskDrafts('org-a', new Date('2026-10-15T00:00:00Z'));
    expect(res.error).toBeNull();
    expect(res.data.map((d) => d.runId)).toEqual(['run-1']);
    expect(calls.filters).toContainEqual(['from', 'task_runs']);
    expect(calls.filters).toContainEqual(['eq', 'nonprofit_id', 'org-a']);
    expect(calls.filters).toContainEqual(['eq', 'status', 'delivered']);
    expect(calls.filters).toContainEqual(['eq', 'level', 'suggest']);
    expect(calls.filters).toContainEqual(['is', 'deleted_at', null]);
    expect(calls.filters).toContainEqual(['gte', 'created_at', '2026-10-01T00:00:00.000Z']);
  });

  it('returns the error, never an empty list that looks like no drafts', async () => {
    result.value = { data: null, error: { message: 'permission denied' } };
    const res = await listTaskDrafts('org-a');
    expect(res.error?.message).toBe('permission denied');
  });

  it('reads nothing without an org', async () => {
    expect(await listTaskDrafts('')).toEqual({ data: [], error: null });
    expect(calls.filters).toEqual([]);
  });
});
