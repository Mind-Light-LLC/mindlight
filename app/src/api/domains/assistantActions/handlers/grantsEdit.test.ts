import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phil's grants edits, client half (area cell PHIL-EDIT-GRANTS). The Edge stages
 * the edit with the values the approver saw under `__from`; these handlers run
 * only after approval and must:
 *   - write only the edited fields, scoped to the work item's org,
 *   - refuse a stale `from` and write nothing,
 *   - never hard delete ("remove" is status skipped).
 * That they never run before approval is proven in `grantsEditApproval.test.ts`.
 * Columns and constraints are attested live in this cell's schema-attestation.md.
 */

type Row = Record<string, unknown>;
interface Op {
  table: string;
  kind: 'select' | 'update' | 'insert';
  values?: Row;
  eqs: Array<[string, unknown]>;
}

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Row[]>,
  ops: [] as Op[],
  userId: 'user-1' as string | null,
}));

vi.mock('../../../client', () => ({
  default: {
    supabase: {
      auth: { getUser: async () => ({ data: { user: db.userId ? { id: db.userId } : null } }) },
      from(table: string) {
        const op: Op = { table, kind: 'select', eqs: [] };
        db.ops.push(op);
        const query = {
          select: () => query,
          limit: () => query,
          maybeSingle: () => query,
          single: () => query,
          update(values: Row) {
            op.kind = 'update';
            op.values = values;
            return query;
          },
          insert(values: Row) {
            op.kind = 'insert';
            op.values = values;
            return query;
          },
          eq(column: string, value: unknown) {
            op.eqs.push([column, value]);
            return query;
          },
          then<T>(resolve: (r: { data: Row[]; error: null }) => T) {
            if (op.kind === 'insert') {
              return Promise.resolve(resolve({ data: [{ id: 'new-ms' }], error: null }));
            }
            const rows = (db.tables[table] ?? []).filter((r) =>
              op.eqs.every(([c, v]) => r[c] === v),
            );
            return Promise.resolve(resolve({ data: rows, error: null }));
          },
        };
        return query;
      },
    },
  },
}));

import { grantEditHandlers } from './grantsEdit';
import { STALE_REFUSAL } from './grantsEditStale';
import type { AssistantActionHandler } from '../../assistantActionsTypes';

const ORG = 'np-1';
const APP = '11111111-1111-4111-8111-111111111111';
const OTHER_APP = '22222222-2222-4222-8222-222222222222';
const MS = '33333333-3333-4333-8333-333333333333';
const MEMBER = '44444444-4444-4444-8444-444444444444';
const PROFILE = '55555555-5555-4555-8555-555555555555';
const OUTSIDER = '66666666-6666-4666-8666-666666666666';

const writes = () => db.ops.filter((op) => op.kind !== 'select');

/** The approved work-item path sets `executeImmediately` (see grantsEdit.ts). */
const approvedRun = (handler: AssistantActionHandler) => (payload: Row, nonprofitId: string) =>
  handler({ ...payload, executeImmediately: true }, nonprofitId);
const from = (values: Row) => ({ read: 'ok', values });

beforeEach(() => {
  db.ops = [];
  db.userId = 'user-1';
  db.tables = {
    nonprofit_grant_applications: [
      {
        id: APP,
        nonprofit_id: ORG,
        status: 'in_progress',
        reminder_date: '2026-02-15T00:00:00+00:00',
        amount_awarded: 40000,
        notes: null,
      },
      { id: OTHER_APP, nonprofit_id: 'np-other', status: 'saved', reminder_date: null },
    ],
    grant_application_milestones: [
      { id: MS, nonprofit_id: ORG, status: 'pending', due_date: '2026-03-01', title: 'Budget' },
    ],
    nonprofit_team: [{ id: MEMBER, profile_id: PROFILE, nonprofit_id: ORG, status: 'active' }],
  };
});

describe('application tools: one kind of change each', () => {
  const setStatus = approvedRun(grantEditHandlers.grant_application_set_status);
  const setDeadline = approvedRun(grantEditHandlers.grant_application_set_deadline);
  const setOwner = approvedRun(grantEditHandlers.grant_application_set_owner);
  const update = approvedRun(grantEditHandlers.grant_application_update);

  it('writes only its own field, scoped to the org, when from still matches', async () => {
    const result = await setDeadline(
      {
        application_id: APP,
        reminder_date: '2026-03-01',
        status: 'submitted',
        __from: from({ reminder_date: '2026-02-15T00:00:00+00:00' }),
      },
      ORG,
    );
    expect(result.success).toBe(true);
    const [write] = writes();
    expect(write).toMatchObject({ table: 'nonprofit_grant_applications', kind: 'update' });
    expect(write.values).toEqual({ reminder_date: '2026-03-01' });
    expect(write.eqs).toEqual([
      ['id', APP],
      ['nonprofit_id', ORG],
    ]);
  });

  it('refuses a stale from and writes nothing', async () => {
    const result = await setDeadline(
      {
        application_id: APP,
        reminder_date: '2026-03-01',
        __from: from({ reminder_date: '2026-02-01T00:00:00+00:00' }),
      },
      ORG,
    );
    expect(result).toEqual({ success: false, data: null, message: STALE_REFUSAL });
    expect(writes()).toEqual([]);
  });

  it('does not void the approval when only an unedited field moved', async () => {
    const result = await update(
      {
        application_id: APP,
        amount_awarded: 45000,
        __from: from({ amount_awarded: 40000, notes: 'changed since' }),
      },
      ORG,
    );
    expect(result.success).toBe(true);
    expect(writes()[0]?.values).toEqual({ amount_awarded: 45000 });
  });

  it('refuses another org application without writing', async () => {
    const result = await setStatus({ application_id: OTHER_APP, status: 'submitted' }, ORG);
    expect(result.success).toBe(false);
    expect(writes()).toEqual([]);
  });

  it('refuses an owner who is not an active member of this org', async () => {
    const result = await setOwner({ application_id: APP, assignee_id: OUTSIDER }, ORG);
    expect(result.success).toBe(false);
    expect(writes()).toEqual([]);
    const ok = await setOwner({ application_id: APP, assignee_id: MEMBER }, ORG);
    expect(ok.success).toBe(true);
  });

  it('refuses a value that does not fit its column', async () => {
    expect((await setStatus({ application_id: APP, status: 'won' }, ORG)).success).toBe(false);
    expect(
      (await setDeadline({ application_id: APP, reminder_date: 'next Friday' }, ORG)).success,
    ).toBe(false);
    expect((await update({ application_id: APP, amount_awarded: -5 }, ORG)).success).toBe(false);
    expect(writes()).toEqual([]);
  });

  it('a tool asked for a field it does not own has nothing to change', async () => {
    const result = await setStatus({ application_id: APP, notes: 'not mine' }, ORG);
    expect(result.success).toBe(false);
    expect(writes()).toEqual([]);
  });
});

describe('grant_milestone_update', () => {
  const run = approvedRun(grantEditHandlers.grant_milestone_update);

  it('sets a milestone aside by status, never a delete', async () => {
    const result = await run(
      { milestone_id: MS, status: 'skipped', __from: from({ status: 'pending' }) },
      ORG,
    );
    expect(result.success).toBe(true);
    expect(writes()).toEqual([
      expect.objectContaining({
        table: 'grant_application_milestones',
        kind: 'update',
        values: { status: 'skipped' },
      }),
    ]);
  });

  it('refuses a stale from and writes nothing', async () => {
    const result = await run(
      { milestone_id: MS, due_date: '2026-04-01', __from: from({ due_date: '2026-02-20' }) },
      ORG,
    );
    expect(result.message).toBe(STALE_REFUSAL);
    expect(writes()).toEqual([]);
  });
});

describe('outside an approved work item', () => {
  it('every grants edit refuses and writes nothing', async () => {
    const payloads: Record<string, Row> = {
      grant_application_set_status: { application_id: APP, status: 'submitted' },
      grant_application_set_deadline: { application_id: APP, reminder_date: '2026-03-01' },
      grant_application_set_owner: { application_id: APP, assignee_id: MEMBER },
      grant_application_update: { application_id: APP, notes: 'x' },
      grant_milestone_update: { milestone_id: MS, status: 'done' },
      grant_milestone_add: { application_id: APP, title: 'Board letter' },
    };
    for (const [name, payload] of Object.entries(payloads)) {
      const result = await grantEditHandlers[name](payload, ORG);
      expect(result.success, name).toBe(false);
    }
    expect(db.ops).toEqual([]);
  });
});

describe('grant_milestone_add', () => {
  const run = approvedRun(grantEditHandlers.grant_milestone_add);

  it('adds a pending milestone proposed by Phil and created by the approver', async () => {
    const result = await run(
      {
        application_id: APP,
        title: 'Board letter',
        due_date: '2026-06-02',
        owner_profile_id: PROFILE,
      },
      ORG,
    );
    expect(result.success).toBe(true);
    const [write] = writes();
    expect(write.values).toEqual({
      title: 'Board letter',
      due_date: '2026-06-02',
      owner_profile_id: PROFILE,
      nonprofit_id: ORG,
      application_id: APP,
      status: 'pending',
      source: 'phil',
      created_by: 'user-1',
    });
  });

  it('refuses an application from another org', async () => {
    const result = await run({ application_id: OTHER_APP, title: 'Board letter' }, ORG);
    expect(result.success).toBe(false);
    expect(writes()).toEqual([]);
  });
});
