import { beforeEach, describe, expect, it, vi } from 'vitest';

// taskBankApi against a recording fake of the supabase client (memberTasks.test.ts style).

interface Call {
  table: string;
  op: 'select' | 'insert';
  payload?: Record<string, unknown>;
  filters: Array<[string, string, unknown]>;
}

const state: {
  userId: string | null;
  includeGetSession: boolean;
  getSessionCalls: number;
  getUserCalls: number;
  calls: Call[];
  results: Record<string, { data: unknown; error: { message: string } | null }>;
} = {
  userId: 'user-1',
  includeGetSession: true,
  getSessionCalls: 0,
  getUserCalls: 0,
  calls: [],
  results: {},
};

function resultFor(table: string, op: string) {
  return state.results[`${table}:${op}`] ?? { data: null, error: null };
}

vi.mock('../../client', () => {
  function query(call: Call) {
    const done = () => Promise.resolve(resultFor(call.table, call.op));
    const q = {
      eq: (c: string, v: unknown) => (call.filters.push(['eq', c, v]), q),
      is: (c: string, v: unknown) => (call.filters.push(['is', c, v]), q),
      gte: (c: string, v: unknown) => (call.filters.push(['gte', c, v]), q),
      lt: (c: string, v: unknown) => (call.filters.push(['lt', c, v]), q),
      order: () => q,
      limit: (n: number) => (call.filters.push(['limit', 'rows', n]), q),
      range: (from: number, to: number) => (call.filters.push(['range', from, to]), q),
      maybeSingle: done,
      single: done,
      select: () => q,
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => done().then(ok, bad),
    };
    return q;
  }
  return {
    api: {
      supabase: {
        get auth() {
          const getUser = async () => {
            state.getUserCalls += 1;
            return { data: { user: state.userId ? { id: state.userId } : null } };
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
            const call: Call = { table, op: 'select', filters: [] };
            state.calls.push(call);
            return query(call);
          },
          insert: (payload: Record<string, unknown>) => {
            const call: Call = { table, op: 'insert', payload, filters: [] };
            state.calls.push(call);
            return query(call);
          },
        }),
      },
    },
  };
});

import { monthWindow, resolveWidgetTierQuota, taskBankApi } from './taskBankApi';
import type { TaskTemplateDraft } from './taskBankTypes';

const NOW = '2026-10-05T12:00:00.000Z';

function template(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tpl-1',
    author_nonprofit_id: 'org-a',
    author_user_id: 'user-1',
    name: 'Thank new donors',
    summary: 'Drafts a thank you for each new gift.',
    instructions: 'Draft a thank you note.',
    allowed_actions: ['donors.draft_thank_you'],
    schedule: 'on_event',
    schedule_event: 'donation.created',
    default_level: 'approve',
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

const draft: TaskTemplateDraft = {
  authorNonprofitId: 'org-a',
  name: 'Thank new donors',
  summary: 'Drafts a thank you for each new gift.',
  instructions: 'Draft a thank you note.',
  allowedActions: ['donors.draft_thank_you'],
  schedule: 'on_event',
  scheduleEvent: 'donation.created',
  defaultLevel: 'approve',
};

beforeEach(() => {
  state.userId = 'user-1';
  state.includeGetSession = true;
  state.getSessionCalls = 0;
  state.getUserCalls = 0;
  state.calls = [];
  state.results = {};
});

describe('createTemplate', () => {
  it('always writes a private draft at version 1 and its version 1 snapshot', async () => {
    state.results['task_templates:insert'] = { data: template(), error: null };
    const res = await taskBankApi.createTemplate(draft);
    expect(res.error).toBeNull();
    expect(state.getSessionCalls).toBe(1);
    expect(state.getUserCalls).toBe(0);
    const [tpl, snap] = state.calls;
    expect(tpl.table).toBe('task_templates');
    expect(tpl.payload).toMatchObject({
      visibility: 'private',
      review_status: 'draft',
      current_version: 1,
      author_user_id: 'user-1',
    });
    expect(tpl.payload).not.toHaveProperty('price_addon_cents');
    expect(snap.table).toBe('task_template_versions');
    expect(snap.payload).toMatchObject({
      template_id: 'tpl-1',
      version: 1,
      author_nonprofit_id: 'org-a',
    });
  });

  it('falls back to getUser when getSession is omitted on a test stub', async () => {
    state.includeGetSession = false;
    state.results['task_templates:insert'] = { data: template(), error: null };
    const res = await taskBankApi.createTemplate(draft);
    expect(res.error).toBeNull();
    expect(state.getSessionCalls).toBe(0);
    expect(state.getUserCalls).toBe(1);
  });

  it("refuses level 'auto' client-side, before any network call", async () => {
    const res = await taskBankApi.createTemplate({ ...draft, defaultLevel: 'auto' });
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe('invalid_level');
    expect(state.calls).toHaveLength(0);
  });

  it('reports a template whose snapshot failed instead of claiming success', async () => {
    state.results['task_templates:insert'] = { data: template(), error: null };
    state.results['task_template_versions:insert'] = { data: null, error: { message: 'denied' } };
    const res = await taskBankApi.createTemplate(draft);
    expect(res.data).toBeNull();
    expect(res.error?.message).toContain('tpl-1');
  });

  it('refuses when signed out', async () => {
    state.userId = null;
    const res = await taskBankApi.createTemplate(draft);
    expect(res.error?.code).toBe('signed_out');
    expect(state.calls).toHaveLength(0);
  });
});

describe('installTemplate', () => {
  it('pins the template current_version', async () => {
    state.results['task_templates:select'] = {
      data: template({ current_version: 3, visibility: 'shared', review_status: 'listed' }),
      error: null,
    };
    state.results['task_installs:insert'] = {
      data: {
        id: 'inst-1',
        nonprofit_id: 'org-b',
        template_id: 'tpl-1',
        pinned_version: 3,
        level: 'suggest',
        enabled: true,
        installed_by: 'user-1',
        created_at: NOW,
        updated_at: NOW,
        deleted_at: null,
      },
      error: null,
    };
    const res = await taskBankApi.installTemplate({
      nonprofitId: 'org-b',
      templateId: 'tpl-1',
      level: 'suggest',
    });
    expect(res.error).toBeNull();
    const insert = state.calls.find((c) => c.table === 'task_installs');
    expect(insert?.payload).toMatchObject({
      pinned_version: 3,
      level: 'suggest',
      installed_by: 'user-1',
    });
  });

  it("refuses level 'auto' before any network call", async () => {
    const res = await taskBankApi.installTemplate({
      nonprofitId: 'org-b',
      templateId: 'tpl-1',
      level: 'auto',
    });
    expect(res.error?.code).toBe('invalid_level');
    expect(state.calls).toHaveLength(0);
  });

  it('says not_found when the template is not visible', async () => {
    const res = await taskBankApi.installTemplate({
      nonprofitId: 'org-b',
      templateId: 'tpl-x',
      level: 'approve',
    });
    expect(res.error?.code).toBe('not_found');
    expect(state.calls.some((c) => c.table === 'task_installs')).toBe(false);
  });
});

describe('getMonthlyUsedUnits', () => {
  it('sums units of counted delivered runs inside the calendar month only', async () => {
    state.results['task_runs:select'] = {
      data: [
        { units: 1, counted: true, status: 'delivered', created_at: '2026-10-01T00:00:00.000Z' },
        { units: 4, counted: true, status: 'delivered', created_at: '2026-10-31T23:59:59.000Z' },
        { units: 2, counted: false, status: 'failed', created_at: '2026-10-03T00:00:00.000Z' },
        { units: 8, counted: false, status: 'delivered', created_at: '2026-10-04T00:00:00.000Z' },
        { units: 3, counted: true, status: 'delivered', created_at: '2026-09-30T23:59:59.000Z' },
        { units: 5, counted: true, status: 'delivered', created_at: '2026-11-01T00:00:00.000Z' },
      ],
      error: null,
    };
    const res = await taskBankApi.getMonthlyUsedUnits('org-a', new Date(NOW));
    expect(res).toEqual({ data: 5, error: null });
    const call = state.calls[0];
    expect(call.filters).toContainEqual(['eq', 'counted', true]);
    expect(call.filters).toContainEqual(['gte', 'created_at', '2026-10-01T00:00:00.000Z']);
    expect(call.filters).toContainEqual(['lt', 'created_at', '2026-11-01T00:00:00.000Z']);
  });

  it('surfaces a database error instead of reporting zero', async () => {
    state.results['task_runs:select'] = { data: null, error: { message: 'boom' } };
    const res = await taskBankApi.getMonthlyUsedUnits('org-a', new Date(NOW));
    expect(res.data).toBeNull();
    expect(res.error?.code).toBe('database');
  });

  it('rolls the window over the year end', () => {
    expect(monthWindow(new Date('2026-12-15T00:00:00.000Z'))).toEqual({
      start: '2026-12-01T00:00:00.000Z',
      end: '2027-01-01T00:00:00.000Z',
    });
  });
});

describe('listListedTemplates', () => {
  it('filters to shared, listed, live templates and narrows by area', async () => {
    state.results['task_templates:select'] = {
      data: [
        template({ id: 'a', visibility: 'shared', review_status: 'listed' }),
        template({
          id: 'b',
          visibility: 'shared',
          review_status: 'listed',
          allowed_actions: ['grants.draft'],
        }),
      ],
      error: null,
    };
    const res = await taskBankApi.listListedTemplates({ area: 'grants' });
    expect(res.data?.map((t) => t.id)).toEqual(['b']);
    const call = state.calls[0];
    expect(call.filters).toContainEqual(['eq', 'visibility', 'shared']);
    expect(call.filters).toContainEqual(['eq', 'review_status', 'listed']);
    expect(call.filters).toContainEqual(['is', 'deleted_at', null]);
  });

  it('fails closed on a malformed row', async () => {
    state.results['task_templates:select'] = { data: [{ id: 'a' }], error: null };
    const res = await taskBankApi.listListedTemplates();
    expect(res.error?.code).toBe('unexpected_shape');
  });
});

describe('Plan-tier widget creation and autonomy gates', () => {
  it('resolves widget tier quotas for Standard (free), Plus, Pro, and Enterprise', () => {
    expect(resolveWidgetTierQuota('free', 0)).toEqual({
      planType: 'free',
      customCount: 0,
      customMax: 0,
      canCreateCustom: false,
      allowedLevels: ['suggest'],
    });
    expect(resolveWidgetTierQuota('plus', 4)).toEqual({
      planType: 'plus',
      customCount: 4,
      customMax: 5,
      canCreateCustom: true,
      allowedLevels: ['suggest', 'approve'],
    });
    expect(resolveWidgetTierQuota('plus', 5).canCreateCustom).toBe(false);
    expect(resolveWidgetTierQuota('pro', 20)).toEqual({
      planType: 'pro',
      customCount: 20,
      customMax: Number.POSITIVE_INFINITY,
      canCreateCustom: true,
      allowedLevels: ['suggest', 'approve', 'auto'],
    });
    expect(resolveWidgetTierQuota('enterprise', 50)).toEqual({
      planType: 'enterprise',
      customCount: 50,
      customMax: Number.POSITIVE_INFINITY,
      canCreateCustom: true,
      allowedLevels: ['suggest', 'approve', 'auto'],
    });
  });

  it('refuses custom widget creation on Standard (free) and after 5 custom widgets on Plus', async () => {
    const freeRes = await taskBankApi.createTemplate(draft, {
      planType: 'free',
      currentCustomCount: 0,
    });
    expect(freeRes.data).toBeNull();
    expect(freeRes.error?.code).toBe('forbidden');
    expect(freeRes.error?.details).toBe('plus');
    expect(state.calls).toHaveLength(0);

    const plusCapRes = await taskBankApi.createTemplate(draft, {
      planType: 'plus',
      currentCustomCount: 5,
    });
    expect(plusCapRes.data).toBeNull();
    expect(plusCapRes.error?.code).toBe('forbidden');
    expect(plusCapRes.error?.details).toBe('pro');
    expect(state.calls).toHaveLength(0);
  });

  it('refuses Approve level install on Standard (free) and allows Suggest on Standard or Approve on Plus', async () => {
    const blocked = await taskBankApi.installTemplate(
      { nonprofitId: 'org-b', templateId: 'tpl-1', level: 'approve' },
      { planType: 'free' },
    );
    expect(blocked.data).toBeNull();
    expect(blocked.error?.code).toBe('forbidden');
    expect(blocked.error?.details).toBe('plus');
    expect(state.calls).toHaveLength(0);
  });

  it('getWidgetCreationQuota reads org plan_type and live authored templates count', async () => {
    state.results['nonprofits:select'] = { data: { plan_type: 'plus' }, error: null };
    state.results['task_templates:select'] = {
      data: [{ id: 't1' }, { id: 't2' }, { id: 't3' }],
      error: null,
    };
    const res = await taskBankApi.getWidgetCreationQuota('org-a');
    expect(res.error).toBeNull();
    expect(res.data).toEqual({
      planType: 'plus',
      customCount: 3,
      customMax: 5,
      canCreateCustom: true,
      allowedLevels: ['suggest', 'approve'],
    });
  });
});
