import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The browser reads its own `phil_agent_tasks` rows and may write only `stop_requested_at`.
 * These tests pin the query shape, the row mapping and that the stop request sends one column.
 */

type Builder = {
  select: (cols: string) => Builder;
  eq: (col: string, value: string) => Builder;
  is: (col: string, value: null) => Builder;
  order: (col: string, opts: { ascending: boolean }) => Builder;
  limit: (n: number) => Builder;
};

interface QueryCall {
  table: string;
  select: string;
  eq: Array<[string, string]>;
  is: string[];
  limit: number | null;
}

const calls: {
  query: QueryCall[];
  update: Array<{ table: string; id: string; payload: Record<string, unknown> }>;
} = { query: [], update: [] };

let queryResult: { data: unknown[] | null; error: unknown } = { data: [], error: null };
let updateError: unknown = null;

vi.mock('@api/client', () => ({
  default: {
    query: async (table: string, build: (q: Builder) => Builder) => {
      const entry: QueryCall = { table, select: '', eq: [], is: [], limit: null };
      const builder: Builder = {
        select: (cols) => {
          entry.select = cols;
          return builder;
        },
        eq: (col, value) => {
          entry.eq.push([col, value]);
          return builder;
        },
        is: (col) => {
          entry.is.push(col);
          return builder;
        },
        order: () => builder,
        limit: (n) => {
          entry.limit = n;
          return builder;
        },
      };
      build(builder);
      calls.query.push(entry);
      return queryResult;
    },
    update: async (table: string, id: string, payload: Record<string, unknown>) => {
      calls.update.push({ table, id, payload });
      return { data: updateError ? null : { id }, error: updateError };
    },
  },
}));

const { agentTasksApi, agentTaskFromRow, isAgentTaskFinished, AGENT_TASKS_PAGE } =
  await import('./agentTasks');

const baseRow = {
  id: 'task-1',
  thread_id: 'thread-1',
  title: '  Merge duplicate donors  ',
  kind: 'duplicate_review',
  status: 'running',
  steps_total: 4,
  steps_done: 2,
  eta_seconds: 600,
  notify: { channels: ['inbox', 'sms'] },
  result_summary: null,
  needs_review_count: 0,
  stop_requested_at: null,
  started_at: '2026-12-09T10:00:00.000Z',
  finished_at: null,
  created_at: '2026-12-09T09:59:00.000Z',
  updated_at: '2026-12-09T10:05:00.000Z',
};

beforeEach(() => {
  calls.query = [];
  calls.update = [];
  queryResult = { data: [], error: null };
  updateError = null;
});

describe('agentTaskFromRow', () => {
  it('maps a running row and trims the title', () => {
    const task = agentTaskFromRow(baseRow);
    expect(task).toMatchObject({
      id: 'task-1',
      threadId: 'thread-1',
      title: 'Merge duplicate donors',
      kind: 'duplicate_review',
      status: 'running',
      stepsTotal: 4,
      stepsDone: 2,
      etaSeconds: 600,
      notifyChannels: ['inbox', 'sms'],
      needsReviewCount: 0,
      updatedAt: '2026-12-09T10:05:00.000Z',
    });
  });

  it('fails safe on unknown status, junk channels and over-counted steps', () => {
    const task = agentTaskFromRow({
      ...baseRow,
      title: '   ',
      status: 'exploded',
      steps_done: 9,
      notify: { channels: ['pager'] },
      needs_review_count: -3,
      updated_at: null,
    });
    expect(task.status).toBe('queued');
    expect(task.title).toBe('Background task');
    expect(task.stepsDone).toBe(4);
    expect(task.notifyChannels).toEqual(['inbox']);
    expect(task.needsReviewCount).toBe(0);
    expect(task.updatedAt).toBe(baseRow.created_at);
  });

  it('reads a missing or array notify value as inbox only', () => {
    expect(agentTaskFromRow({ ...baseRow, notify: null }).notifyChannels).toEqual(['inbox']);
    expect(agentTaskFromRow({ ...baseRow, notify: ['email'] }).notifyChannels).toEqual(['inbox']);
  });

  it('treats done, failed and stopped as finished', () => {
    expect(isAgentTaskFinished('done')).toBe(true);
    expect(isAgentTaskFinished('failed')).toBe(true);
    expect(isAgentTaskFinished('stopped')).toBe(true);
    expect(isAgentTaskFinished('running')).toBe(false);
    expect(isAgentTaskFinished('queued')).toBe(false);
  });
});

describe('agentTasksApi.list', () => {
  it('reads live rows for the org, newest page only', async () => {
    queryResult = { data: [baseRow], error: null };
    const r = await agentTasksApi.list(' org-1 ');
    expect(r.error).toBeNull();
    expect(r.data).toHaveLength(1);
    const [call] = calls.query;
    expect(call.table).toBe('phil_agent_tasks');
    expect(call.eq).toEqual([['nonprofit_id', 'org-1']]);
    expect(call.is).toEqual(['deleted_at']);
    expect(call.limit).toBe(AGENT_TASKS_PAGE);
    expect(call.select).not.toContain('instructions');
    expect(call.select).not.toContain('user_id');
  });

  it('refuses an empty org id without querying', async () => {
    const r = await agentTasksApi.list('  ');
    expect(r.error?.message).toMatch(/nonprofit id/);
    expect(calls.query).toHaveLength(0);
  });

  it('returns the error and no rows when the read fails', async () => {
    queryResult = { data: null, error: new Error('rls') };
    const r = await agentTasksApi.list('org-1');
    expect(r.data).toEqual([]);
    expect(r.error?.message).toBe('rls');
  });
});

describe('agentTasksApi.get', () => {
  it('returns null when RLS hides the row', async () => {
    const r = await agentTasksApi.get('task-9');
    expect(r).toEqual({ data: null, error: null });
    expect(calls.query[0].eq).toEqual([['id', 'task-9']]);
  });

  it('maps the row it finds', async () => {
    queryResult = { data: [{ ...baseRow, status: 'done', needs_review_count: 3 }], error: null };
    const r = await agentTasksApi.get('task-1');
    expect(r.data?.status).toBe('done');
    expect(r.data?.needsReviewCount).toBe(3);
  });
});

describe('agentTasksApi.requestStop', () => {
  it('writes only stop_requested_at', async () => {
    const r = await agentTasksApi.requestStop('task-1');
    expect(r.error).toBeNull();
    expect(calls.update).toHaveLength(1);
    expect(calls.update[0].table).toBe('phil_agent_tasks');
    expect(calls.update[0].id).toBe('task-1');
    expect(Object.keys(calls.update[0].payload)).toEqual(['stop_requested_at']);
  });

  it('surfaces a refused write', async () => {
    updateError = { message: 'permission denied' };
    const r = await agentTasksApi.requestStop('task-1');
    expect(r.error).toBeInstanceOf(Error);
  });

  it('refuses an empty id without writing', async () => {
    const r = await agentTasksApi.requestStop('');
    expect(r.error?.message).toMatch(/task id/);
    expect(calls.update).toHaveLength(0);
  });
});
