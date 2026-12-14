import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The result view's two reads (cell C5): one task with what was asked and its recorded steps,
 * and the work items that task staged, found by `approval_route.origin = agent:<id>`.
 */

interface Call {
  table: string;
  select: string;
  eq: Array<[string, string]>;
  in: Array<[string, string[]]>;
  is: string[];
  order: string[];
  limit: number | null;
}

type Builder = {
  select: (cols: string) => Builder;
  eq: (col: string, value: string) => Builder;
  in: (col: string, values: string[]) => Builder;
  is: (col: string, value: null) => Builder;
  order: (col: string, opts: { ascending: boolean }) => Builder;
  limit: (n: number) => Builder;
};

const calls: Call[] = [];
let result: { data: unknown[] | null; error: unknown } = { data: [], error: null };

vi.mock('@api/client', () => ({
  default: {
    query: async (table: string, build: (q: Builder) => Builder) => {
      const c: Call = { table, select: '', eq: [], in: [], is: [], order: [], limit: null };
      const b: Builder = {
        select: (cols) => ((c.select = cols), b),
        eq: (col, value) => (c.eq.push([col, value]), b),
        in: (col, values) => (c.in.push([col, values]), b),
        is: (col) => (c.is.push(col), b),
        order: (col) => (c.order.push(col), b),
        limit: (n) => ((c.limit = n), b),
      };
      build(b);
      calls.push(c);
      return result;
    },
    update: async () => ({ error: null }),
  },
}));

const { agentTaskDetailApi, agentTaskDetailFromRow, agentTaskOrigin } =
  await import('./agentTasksDetail');

const ID = '0b7c2c1e-5a3f-4d8e-9a51-2f6b8d1c4e7a';

function row(over: Record<string, unknown> = {}) {
  return {
    id: ID,
    thread_id: null,
    title: 'Build the Volunteers workspace',
    kind: 'workspace_build',
    status: 'done',
    steps_total: 2,
    steps_done: 2,
    eta_seconds: null,
    notify: { channels: ['inbox'] },
    result_summary: 'Ready.',
    needs_review_count: 1,
    stop_requested_at: null,
    started_at: '2026-12-09T17:42:00.000Z',
    finished_at: '2026-12-09T17:47:00.000Z',
    created_at: '2026-12-09T17:41:00.000Z',
    updated_at: '2026-12-09T17:47:00.000Z',
    instructions: '  Create the Volunteers workspace.  ',
    result: {
      steps: [
        { index: 1, summary: 'Imported shifts.' },
        { index: 0, summary: 'Created the workspace.' },
        { index: 'x', summary: 'bad index' },
        { index: 2, summary: '   ' },
      ],
      workItemIds: ['wi-1', 7, ''],
      citations: [],
    },
    ...over,
  };
}

beforeEach(() => {
  calls.length = 0;
  result = { data: [], error: null };
});

describe('agentTaskDetailApi.getDetail', () => {
  it('reads one live task with its instructions and result, owner-filtered by RLS', async () => {
    result = { data: [row()], error: null };
    const r = await agentTaskDetailApi.getDetail(` ${ID} `);
    expect(calls[0].table).toBe('phil_agent_tasks');
    expect(calls[0].select).toContain('instructions, result');
    expect(calls[0].eq).toEqual([['id', ID]]);
    expect(calls[0].is).toEqual(['deleted_at']);
    expect(r.error).toBeNull();
    expect(r.data?.instructions).toBe('Create the Volunteers workspace.');
    expect(r.data?.steps).toEqual([
      { index: 0, summary: 'Created the workspace.' },
      { index: 1, summary: 'Imported shifts.' },
    ]);
    expect(r.data?.workItemIds).toEqual(['wi-1']);
  });

  it('returns null, not an error, when the task is not the caller', async () => {
    const r = await agentTaskDetailApi.getDetail(ID);
    expect(r).toEqual({ data: null, error: null });
  });

  it('refuses an empty id without querying', async () => {
    const r = await agentTaskDetailApi.getDetail('  ');
    expect(r.error).toBeInstanceOf(Error);
    expect(calls).toHaveLength(0);
  });

  it('reads a stop reason and tolerates a running task with no result yet', () => {
    expect(agentTaskDetailFromRow(row({ result: { reason: 'stopped' } })).endReason).toBe(
      'stopped',
    );
    const running = agentTaskDetailFromRow(row({ status: 'running', result: null }));
    expect(running.steps).toEqual([]);
    expect(running.workItemIds).toEqual([]);
    expect(running.endReason).toBeNull();
  });
});

describe('agentTaskDetailApi.listWorkItems', () => {
  it('reads the org work items whose approval route names this task', async () => {
    result = { data: [{ id: 'wi-1' }], error: null };
    const r = await agentTaskDetailApi.listWorkItems('np-1', ID);
    expect(calls[0].table).toBe('phil_work_items');
    expect(calls[0].select).not.toContain('*');
    expect(calls[0].select).toContain('approval_route');
    expect(calls[0].select).toContain('observed_clock');
    expect(calls[0].select.split(', ')).toHaveLength(28);
    expect(calls[0].select.endsWith('decided_out_of_route_reason')).toBe(true);
    expect(calls[0].eq).toEqual([
      ['nonprofit_id', 'np-1'],
      ['approval_route->>origin', `agent:${ID}`],
    ]);
    expect(calls[0].in[0][0]).toBe('status');
    expect(calls[0].in[0][1]).not.toContain('draft');
    expect(calls[0].limit).toBe(50);
    expect(r.data).toHaveLength(1);
  });

  it('refuses without an org or a task', async () => {
    expect((await agentTaskDetailApi.listWorkItems('', ID)).error).toBeInstanceOf(Error);
    expect((await agentTaskDetailApi.listWorkItems('np-1', '')).error).toBeInstanceOf(Error);
    expect(calls).toHaveLength(0);
  });

  it('keys the origin the worker stamps', () => {
    expect(agentTaskOrigin(` ${ID} `)).toBe(`agent:${ID}`);
  });
});
