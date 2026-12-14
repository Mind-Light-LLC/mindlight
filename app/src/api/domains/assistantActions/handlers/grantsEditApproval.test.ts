import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Nothing Phil stages for a grant is written until a person approves it.
 *
 * A staged grants edit reaches the client as a `pending_approval` work item whose
 * `draft_action` names the handler. `assistantActions.executeWorkItem` must claim
 * the approval server side (`work-item-approve`, the approver floor) BEFORE the
 * handler writes, and must write nothing when the claim is refused or the item
 * was already decided. Driven through the real `executeWorkItem` and the real
 * grants handlers; only the network edges are faked.
 */

type Row = Record<string, unknown>;

const state = vi.hoisted(() => ({
  log: [] as string[],
  tables: {} as Record<string, Row[]>,
  approval: { error: null as { message: string } | null },
  workItem: null as Row | null,
}));

vi.mock('../../intelligence', () => ({
  intelligenceApi: {
    logAction: vi.fn().mockResolvedValue({}),
    getWorkItemById: async () => ({ data: state.workItem, error: null }),
    approveWorkItem: async () => {
      state.log.push('approve');
      return { data: state.approval.error ? null : {}, error: state.approval.error };
    },
  },
}));

vi.mock('../../../client', () => ({
  default: {
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: 'approver-1' } } }) },
      from(table: string) {
        const eqs: Array<[string, unknown]> = [];
        let kind = 'select';
        const query = {
          select: () => query,
          limit: () => query,
          maybeSingle: () => query,
          single: () => query,
          update: () => ((kind = 'update'), state.log.push(`update:${table}`), query),
          insert: () => ((kind = 'insert'), state.log.push(`insert:${table}`), query),
          eq(column: string, value: unknown) {
            eqs.push([column, value]);
            return query;
          },
          then<T>(resolve: (r: { data: Row[]; error: null }) => T) {
            const rows = (state.tables[table] ?? []).filter((r) =>
              eqs.every(([c, v]) => r[c] === v),
            );
            return Promise.resolve(
              resolve({ data: kind === 'insert' ? [{ id: 'x' }] : rows, error: null }),
            );
          },
        };
        return query;
      },
    },
  },
}));

import { assistantActions } from '../../assistantActions';

const ORG = 'np-1';
const APP = '11111111-1111-4111-8111-111111111111';

function pendingEdit(status = 'pending_approval'): Row {
  return {
    id: 'work-1',
    nonprofit_id: ORG,
    assistant_key: 'phil',
    status,
    draft_action: {
      kind: 'phil_staged_action',
      executable: true,
      executor: 'assistant_action',
      actionName: 'grant_application_set_status',
      nonprofitId: ORG,
      payload: {
        application_id: APP,
        status: 'submitted',
        __from: { read: 'ok', values: { status: 'in_progress' } },
      },
    },
  };
}

beforeEach(() => {
  state.log = [];
  state.approval.error = null;
  state.workItem = pendingEdit();
  state.tables = {
    nonprofit_grant_applications: [{ id: APP, nonprofit_id: ORG, status: 'in_progress' }],
  };
});

describe('approved grants edits', () => {
  it('claims the approval before the handler writes', async () => {
    const result = await assistantActions.executeWorkItem('work-1', { userId: 'approver-1' });
    expect(result.success).toBe(true);
    expect(result.executedActionName).toBe('grant_application_set_status');
    // Claim first, then the write; the later approve call records the outcome.
    expect(state.log.slice(0, 2)).toEqual(['approve', 'update:nonprofit_grant_applications']);
  });

  it('writes nothing when the approval claim is refused', async () => {
    state.approval.error = { message: 'below the approver floor' };
    const result = await assistantActions.executeWorkItem('work-1', { userId: 'member-1' });
    expect(result.success).toBe(false);
    expect(state.log).toEqual(['approve']);
  });

  it('writes nothing for an item that was already decided', async () => {
    state.workItem = pendingEdit('rejected');
    const result = await assistantActions.executeWorkItem('work-1', { userId: 'approver-1' });
    expect(result.success).toBe(false);
    expect(state.log).toEqual([]);
  });
});
