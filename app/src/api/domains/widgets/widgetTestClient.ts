/** Test-only recording fake of the supabase client; results queue per `table:op`. */
const NOW = '2026-10-08T12:00:00.000Z';

export function installRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'inst-1',
    nonprofit_id: 'org-a',
    template_id: 'tpl-1',
    pinned_version: 1,
    tab: 'donors',
    page_id: null,
    position: 0,
    level: 'suggest',
    enabled: true,
    kept: false,
    schedule: null,
    parent_install_id: null,
    added_by: 'user-1',
    task_templates: {
      name: 'Thank donors within 48 hours',
      kind: 'task',
      descriptor: null,
      author_nonprofit_id: 'org-a',
    },
    ...overrides,
  };
}

export function templateRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tpl-2',
    author_nonprofit_id: 'org-a',
    author_user_id: 'user-1',
    name: 'Call lapsed donors this week',
    summary: 's',
    instructions: 'i',
    allowed_actions: ['donor-list'],
    schedule: 'weekly',
    schedule_event: null,
    default_level: 'suggest',
    size_units: 1,
    price_addon_cents: 0,
    visibility: 'private',
    review_status: 'draft',
    current_version: 1,
    created_at: NOW,
    updated_at: NOW,
    deleted_at: null,
    ...overrides,
  };
}

/** A saved card on the Finances page, as workspace_workflow_placements returns it. */
export function cardRow(key = 'runway', overrides: Record<string, unknown> = {}) {
  return {
    id: `row-${key}`,
    nonprofit_id: 'org-a',
    workspace_tab: 'financials',
    page_id: null,
    workflow_key: key,
    position: 0,
    pinned: false,
    col_span: null,
    row_span: null,
    created_by: 'user-1',
    deleted_at: null,
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

type Op = 'select' | 'insert' | 'update' | 'delete';
type Res = { data: unknown; error: { message: string; code?: string } | null };

export interface FakeCall {
  table: string;
  op: Op;
  payload?: Record<string, unknown>;
  /** The rows of a bulk insert. `payload` is unset for one. */
  rows?: Record<string, unknown>[];
  filters: Array<[string, string, unknown]>;
}

export const fake: { userId: string | null; calls: FakeCall[]; queue: Record<string, Res[]> } = {
  userId: 'user-1',
  calls: [],
  queue: {},
};

export function resetFake(): void {
  fake.userId = 'user-1';
  fake.calls = [];
  fake.queue = {};
}

export function queue(key: string, ...results: Res[]): void {
  fake.queue[key] = [...(fake.queue[key] ?? []), ...results];
}

export function callsTo(table: string, op: Op): FakeCall[] {
  return fake.calls.filter((c) => c.table === table && c.op === op);
}

export function filterValue(call: FakeCall, kind: string, column: string): unknown {
  return call.filters.find(([k, c]) => k === kind && c === column)?.[2];
}

function next(call: FakeCall): Promise<Res> {
  const key = `${call.table}:${call.op}`;
  const fallback: Res = { data: call.op === 'select' ? [] : null, error: null };
  return Promise.resolve(fake.queue[key]?.shift() ?? fallback);
}

function builder(call: FakeCall) {
  let pending: Promise<Res> | null = null;
  const done = () => (pending ??= next(call));
  const filter = (kind: string) => (column: string, value: unknown) => {
    call.filters.push([kind, column, value]);
    return q;
  };
  const q = {
    select: () => q,
    eq: filter('eq'),
    is: filter('is'),
    in: filter('in'),
    gte: filter('gte'),
    lt: filter('lt'),
    order: filter('order'),
    limit: (n: number) => filter('limit')('rows', n),
    range: () => q,
    single: done,
    maybeSingle: done,
    then: (ok: (v: Res) => unknown, bad?: (e: unknown) => unknown) => done().then(ok, bad),
  };
  return q;
}

export const fakeSupabase = {
  auth: {
    getUser: async () => ({ data: { user: fake.userId ? { id: fake.userId } : null } }),
  },
  from: (table: string) => {
    const start = (op: Op, payload?: Record<string, unknown> | Record<string, unknown>[]) => {
      const call: FakeCall = Array.isArray(payload)
        ? { table, op, rows: payload, filters: [] }
        : { table, op, payload, filters: [] };
      fake.calls.push(call);
      return builder(call);
    };
    return {
      select: () => start('select'),
      insert: (payload: Record<string, unknown> | Record<string, unknown>[]) =>
        start('insert', payload),
      update: (payload: Record<string, unknown>) => start('update', payload),
      delete: () => start('delete'),
    };
  },
};
