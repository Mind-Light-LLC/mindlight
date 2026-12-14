import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ReadCall {
  table: string;
  filters: Array<[string, string, unknown]>;
}

const state: {
  userId: string | null;
  includeGetSession: boolean;
  getSessionCalls: number;
  getUserCalls: number;
  calls: ReadCall[];
  own: unknown;
  shared: unknown;
  sharedError: { message: string } | null;
} = {
  userId: 'person-1',
  includeGetSession: true,
  getSessionCalls: 0,
  getUserCalls: 0,
  calls: [],
  own: [],
  shared: [],
  sharedError: null,
};

vi.mock('../../client', () => ({
  api: {
    supabase: {
      get auth() {
        const getUser = async () => {
          state.getUserCalls += 1;
          return {
            data: { user: state.userId ? { id: state.userId } : null },
            error: null,
          };
        };
        if (!state.includeGetSession) {
          return { getUser };
        }
        return {
          getSession: async () => {
            state.getSessionCalls += 1;
            return {
              data: { session: state.userId ? { user: { id: state.userId } } : null },
              error: null,
            };
          },
          getUser,
        };
      },
      from: (table: string) => ({
        select: () => {
          const call: ReadCall = { table, filters: [] };
          state.calls.push(call);
          const query = {
            eq: (column: string, value: unknown) => (
              call.filters.push(['eq', column, value]),
              query
            ),
            is: (column: string, value: unknown) => (
              call.filters.push(['is', column, value]),
              query
            ),
            order: () => query,
            limit: (count: number) => (call.filters.push(['limit', 'rows', count]), query),
            then: (ok: (value: unknown) => unknown, bad?: (error: unknown) => unknown) => {
              const own = call.filters.some(
                ([kind, column]) => kind === 'eq' && column === 'author_nonprofit_id',
              );
              const result = own
                ? { data: state.own, error: null }
                : { data: state.shared, error: state.sharedError };
              return Promise.resolve(result).then(ok, bad);
            },
          };
          return query;
        },
      }),
    },
  },
}));

import { widgetLibraryApi } from './widgetLibraryApi';

const template = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  author_nonprofit_id: 'org-1',
  name: id,
  summary: 'Supports a real nonprofit job.',
  kind: 'task',
  descriptor: null,
  visibility: 'private',
  review_status: 'draft',
  created_at: '2026-11-05T00:00:00Z',
  deleted_at: null,
  ...overrides,
});
const descriptor = (kind: string, tab: string) => ({ version: 1, kind, tab });

beforeEach(() => {
  state.userId = 'person-1';
  state.includeGetSession = true;
  state.getSessionCalls = 0;
  state.getUserCalls = 0;
  state.calls = [];
  state.own = [];
  state.shared = [];
  state.sharedError = null;
});

describe('widgetLibraryApi.listForWorkspace', () => {
  it('asks only for own and reviewed shared templates, then limits the result to this workspace', async () => {
    state.own = [
      template('own-task'),
      template('own-tool', { kind: 'tool', descriptor: descriptor('tool', 'programs') }),
      template('other-workspace', { kind: 'tool', descriptor: descriptor('tool', 'grants') }),
      template('incomplete-kit', { kind: 'kit' }),
      template('other-private', { author_nonprofit_id: 'org-2' }),
    ];
    state.shared = [
      template('shared-kit', {
        author_nonprofit_id: 'org-2',
        kind: 'kit',
        descriptor: descriptor('kit', 'programs'),
        visibility: 'shared',
        review_status: 'listed',
      }),
      template('unreviewed', {
        author_nonprofit_id: 'org-2',
        visibility: 'shared',
        review_status: 'draft',
      }),
      template('own-tool', {
        kind: 'tool',
        descriptor: descriptor('tool', 'programs'),
        visibility: 'shared',
        review_status: 'listed',
      }),
    ];

    const result = await widgetLibraryApi.listForWorkspace('org-1', 'programs');
    expect(result.error).toBeNull();
    expect(state.getSessionCalls).toBe(1);
    expect(state.getUserCalls).toBe(0);
    expect(result.data?.templates.map((row) => [row.id, row.source, row.installable])).toEqual([
      ['own-task', 'team', true],
      ['own-tool', 'team', true],
      ['incomplete-kit', 'team', false],
      ['shared-kit', 'shared', true],
    ]);
    expect(state.calls).toHaveLength(2);
    expect(state.calls[0].filters).toContainEqual(['eq', 'author_nonprofit_id', 'org-1']);
    expect(state.calls[1].filters).toContainEqual(['eq', 'visibility', 'shared']);
    expect(state.calls[1].filters).toContainEqual(['eq', 'review_status', 'listed']);
    expect(state.calls.every((call) => call.table === 'task_templates')).toBe(true);
    expect(
      state.calls.every((call) =>
        call.filters.some(
          (filter) => filter[0] === 'is' && filter[1] === 'deleted_at' && filter[2] === null,
        ),
      ),
    ).toBe(true);
  });

  it('requires a signed-in caller and a known workspace before a database read', async () => {
    state.userId = null;
    expect((await widgetLibraryApi.listForWorkspace('org-1', 'programs')).error?.code).toBe(
      'signed_out',
    );
    expect((await widgetLibraryApi.listForWorkspace('org-1', 'invalid')).error?.code).toBe(
      'invalid_input',
    );
    expect(state.calls).toHaveLength(0);
  });

  it('shows a failed read as an error instead of an empty catalog', async () => {
    state.sharedError = { message: 'read denied' };
    const result = await widgetLibraryApi.listForWorkspace('org-1', 'programs');
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe('database');
  });

  it('refuses a malformed descriptor instead of silently omitting a template', async () => {
    state.own = [template('broken', { descriptor: { version: 1, kind: 'tool' } })];
    const result = await widgetLibraryApi.listForWorkspace('org-1', 'programs');
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe('unexpected_shape');
  });

  it('falls back to getUser when getSession is omitted on a test stub', async () => {
    state.includeGetSession = false;
    state.own = [template('own-task')];
    const result = await widgetLibraryApi.listForWorkspace('org-1', 'programs');
    expect(result.error).toBeNull();
    expect(state.getSessionCalls).toBe(0);
    expect(state.getUserCalls).toBe(1);
  });
});
