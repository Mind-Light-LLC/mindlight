/**
 * In-memory stand-in for the Supabase client, for the Organization and people
 * edit handler tests. Supports exactly the calls `guardedUpdate` and the tool
 * handlers make: select/eq/maybeSingle reads, update/eq/is/select writes (which
 * a per-table `policy` may refuse, like a row policy returning zero rows), one
 * RPC and `auth.getUser`. Test-only. No `any`, no em dashes.
 */

export type Row = Record<string, unknown>;
type Filter = { column: string; value: unknown };

export interface FakeEditDb {
  tables: Record<string, Row[]>;
  writes: Array<{ table: string; values: Row }>;
  userId: string | null;
  rpcResult: boolean;
  policy: Record<string, (row: Row) => boolean>;
}

export function createFakeEditDb(): FakeEditDb {
  return { tables: {}, writes: [], userId: 'me', rpcResult: true, policy: {} };
}

const matches = (row: Row, filters: Filter[]) =>
  filters.every((f) => (f.value === null ? row[f.column] == null : row[f.column] === f.value));

export function fakeSupabase(db: FakeEditDb) {
  return {
    auth: { getUser: async () => ({ data: { user: db.userId ? { id: db.userId } : null } }) },
    from(table: string) {
      return {
        select(_columns: string) {
          const filters: Filter[] = [];
          const query = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return query;
            },
            maybeSingle: async () => {
              const rows = (db.tables[table] ?? []).filter((r) => matches(r, filters));
              return { data: rows.length === 1 ? { ...rows[0] } : null, error: null };
            },
          };
          return query;
        },
        update(values: Row) {
          const filters: Filter[] = [];
          const run = () => {
            const allowed = db.policy[table] ?? (() => true);
            const hit = (db.tables[table] ?? []).filter((r) => matches(r, filters) && allowed(r));
            for (const row of hit) Object.assign(row, values);
            if (hit.length > 0) db.writes.push({ table, values });
            return { data: hit.map((r) => ({ id: r.id })), error: null };
          };
          const query = {
            eq(column: string, value: unknown) {
              filters.push({ column, value });
              return query;
            },
            is(column: string, value: null) {
              filters.push({ column, value });
              return query;
            },
            select(_columns: string) {
              return query;
            },
            then<T>(resolve: (value: { data: Row[]; error: null }) => T) {
              return Promise.resolve(run()).then(resolve);
            },
          };
          return query;
        },
      };
    },
  };
}

/** The `__from` a stage would store, keyed by the tool's arg keys. */
export const staged = (values: Record<string, string | null>) => ({
  read: 'ok' as const,
  values,
});

/** Two organizations, three team rows and one task: the fixture every handler test seeds. */
export const ORG = 'org-1';
export const ME = '11111111-1111-4111-8111-111111111111';
export const MATE = '22222222-2222-4222-8222-222222222222';

export function seedEditDb(): FakeEditDb {
  const db = createFakeEditDb();
  db.userId = ME;
  db.tables = {
    nonprofits: [{ id: ORG, name: 'Old Name', website_url: null, tagline: 'Old tag' }],
    nonprofit_team: [
      {
        id: 'tm-1',
        nonprofit_id: ORG,
        profile_id: MATE,
        role: 'staff',
        job_title: 'Coordinator',
        status: 'active',
      },
      {
        id: 'tm-other',
        nonprofit_id: 'org-2',
        profile_id: MATE,
        role: 'staff',
        job_title: 'X',
        status: 'active',
      },
      {
        id: 'tm-pending',
        nonprofit_id: ORG,
        profile_id: null,
        role: 'staff',
        job_title: null,
        status: 'pending',
      },
    ],
    nonprofit_member_tasks: [
      {
        id: 'task-1',
        nonprofit_id: ORG,
        assigner_profile_id: ME,
        assignee_profile_id: ME,
        status: 'open',
        due_date: '2027-03-01T00:00:00+00:00',
        completed_at: null,
      },
    ],
  };
  return db;
}
