import { beforeEach, describe, expect, it, vi } from 'vitest';

const INSTALL = '00000000-0000-4000-8000-000000000011';
const PROGRAM = '00000000-0000-4000-8000-000000000022';

interface UpdateCall {
  table: string;
  patch: Record<string, unknown>;
  filters: Array<[string, string, unknown]>;
  columns: string | null;
}

const state = vi.hoisted(() => ({
  signedIn: true,
  calls: [] as UpdateCall[],
  result: { data: null as unknown, error: null as { message: string; code?: string } | null },
}));

vi.mock('../../client', () => ({
  api: {
    supabase: {
      auth: {
        getUser: async () => ({ data: { user: state.signedIn ? { id: 'user-a' } : null } }),
      },
      from: (table: string) => ({
        update: (patch: Record<string, unknown>) => {
          const call: UpdateCall = { table, patch, filters: [], columns: null };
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
            select: (columns: string) => ((call.columns = columns), query),
            maybeSingle: async () => state.result,
          };
          return query;
        },
      }),
    },
  },
}));

import { widgetProgramBindingApi } from './widgetProgramBindingApi';

beforeEach(() => {
  state.signedIn = true;
  state.calls = [];
  state.result = { data: { id: INSTALL, program_id: PROGRAM }, error: null };
});

describe('widgetProgramBindingApi.bind', () => {
  it('binds a placed tool to one program under the installing organization', async () => {
    const result = await widgetProgramBindingApi.bind(INSTALL, 'org-a', PROGRAM);
    expect(result).toEqual({ data: { installId: INSTALL, programId: PROGRAM }, error: null });
    expect(state.calls).toEqual([
      {
        table: 'task_installs',
        patch: { program_id: PROGRAM },
        filters: [
          ['eq', 'id', INSTALL],
          ['eq', 'nonprofit_id', 'org-a'],
          ['is', 'retired_at', null],
          ['is', 'deleted_at', null],
        ],
        columns: 'id, program_id',
      },
    ]);
  });

  it('refuses malformed identities and signed-out callers before a write', async () => {
    const malformed = await widgetProgramBindingApi.bind('wrong', 'org-a', PROGRAM);
    expect(malformed.error?.code).toBe('invalid_input');
    expect(state.calls).toHaveLength(0);

    state.signedIn = false;
    const signedOut = await widgetProgramBindingApi.bind(INSTALL, 'org-a', PROGRAM);
    expect(signedOut.error?.code).toBe('signed_out');
    expect(state.calls).toHaveLength(0);
  });

  it('reports an RLS-filtered row or a cross-organization program as refused', async () => {
    state.result = { data: null, error: null };
    const hidden = await widgetProgramBindingApi.bind(INSTALL, 'org-a', PROGRAM);
    expect(hidden.error?.code).toBe('forbidden');

    state.result = { data: null, error: { message: 'foreign key violation', code: '23503' } };
    const foreign = await widgetProgramBindingApi.bind(INSTALL, 'org-a', PROGRAM);
    expect(foreign.error?.code).toBe('forbidden');
  });

  it('does not claim success from a malformed receipt', async () => {
    state.result = { data: { id: INSTALL, program_id: 'another-program' }, error: null };
    const result = await widgetProgramBindingApi.bind(INSTALL, 'org-a', PROGRAM);
    expect(result.error?.code).toBe('unexpected_shape');
  });
});
