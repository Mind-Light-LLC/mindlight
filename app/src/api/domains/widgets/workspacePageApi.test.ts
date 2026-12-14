import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callsTo, fake, filterValue, queue, resetFake } from './widgetTestClient';

vi.mock('../../client', async () => ({
  api: { supabase: (await import('./widgetTestClient')).fakeSupabase },
}));

import { workspacePageApi } from './workspacePageApi';

const pageRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'page-1',
  nonprofit_id: 'org-a',
  workspace_tab: 'programs',
  title: 'Food access',
  position: 2,
  pinned: false,
  created_by: 'user-1',
  archived_at: null,
  created_at: '2026-11-05T07:00:00Z',
  updated_at: '2026-11-05T07:00:00Z',
  ...overrides,
});

beforeEach(resetFake);

describe('workspacePageApi', () => {
  it('lists active pages for one organization and workspace', async () => {
    queue('workspace_pages:select', { data: [pageRow()], error: null });
    const result = await workspacePageApi.list('org-a', 'programs');
    expect(result.data?.map((page) => page.title)).toEqual(['Food access']);
    const call = callsTo('workspace_pages', 'select')[0];
    expect(filterValue(call, 'eq', 'nonprofit_id')).toBe('org-a');
    expect(filterValue(call, 'eq', 'workspace_tab')).toBe('programs');
    expect(filterValue(call, 'is', 'archived_at')).toBeNull();
  });

  it('creates a page after the last active position as the signed-in person', async () => {
    queue('workspace_pages:select', { data: [{ position: 2 }], error: null });
    queue('workspace_pages:insert', {
      data: pageRow({ id: 'page-3', title: 'Grant reports', position: 3 }),
      error: null,
    });
    const result = await workspacePageApi.create('org-a', 'programs', ' Grant reports ');
    expect(result.data?.title).toBe('Grant reports');
    expect(callsTo('workspace_pages', 'insert')[0].payload).toEqual({
      nonprofit_id: 'org-a',
      workspace_tab: 'programs',
      title: 'Grant reports',
      position: 3,
      created_by: 'user-1',
    });
  });

  it('rejects invalid page data and a signed-out caller before writes', async () => {
    expect((await workspacePageApi.create('org-a', 'programs', '  ')).error?.code).toBe(
      'invalid_input',
    );
    expect((await workspacePageApi.list('org-a', 'home' as 'programs')).error?.code).toBe(
      'invalid_input',
    );
    expect(fake.calls).toEqual([]);
    fake.userId = null;
    expect((await workspacePageApi.create('org-a', 'programs', 'Food access')).error?.code).toBe(
      'signed_out',
    );
    expect(fake.calls).toEqual([]);
  });

  it('reports an RLS-filtered page edit as forbidden', async () => {
    queue('workspace_pages:update', { data: null, error: null });
    const result = await workspacePageApi.rename('page-1', 'New name');
    expect(result.error?.code).toBe('forbidden');
    expect(filterValue(callsTo('workspace_pages', 'update')[0], 'eq', 'id')).toBe('page-1');
  });

  it('pins, moves and archives through limited update columns', async () => {
    queue(
      'workspace_pages:update',
      { data: pageRow({ pinned: true }), error: null },
      { data: pageRow({ position: 5 }), error: null },
      { data: pageRow({ archived_at: '2026-11-05T07:10:00Z' }), error: null },
    );
    expect((await workspacePageApi.pin('page-1', true)).data?.pinned).toBe(true);
    expect((await workspacePageApi.move('page-1', 5)).data?.position).toBe(5);
    expect((await workspacePageApi.archive('page-1')).data?.archivedAt).toBe(
      '2026-11-05T07:10:00Z',
    );
    expect(
      callsTo('workspace_pages', 'update').map((call) => Object.keys(call.payload ?? {})),
    ).toEqual([['pinned'], ['position'], ['archived_at']]);
  });

  it('refuses a malformed database row instead of silently dropping it', async () => {
    queue('workspace_pages:select', { data: [pageRow({ workspace_tab: 'home' })], error: null });
    const result = await workspacePageApi.list('org-a', 'programs');
    expect(result.error?.code).toBe('unexpected_shape');
  });

  it('creates and updates custom workspace appearance fields and falls back cleanly pre-migration', async () => {
    queue('workspace_pages:select', { data: [], error: null });
    queue('workspace_pages:insert', {
      data: pageRow({
        id: 'page-9',
        title: 'Case Management',
        position: 0,
        icon_id: 'cases',
        color_id: 'cases',
        rail_group: 'primary',
      }),
      error: null,
    });
    const created = await workspacePageApi.create('org-a', 'programs', 'Case Management', {
      iconId: 'cases',
      colorId: 'cases',
      railGroup: 'primary',
    });
    expect(created.data).toMatchObject({
      id: 'page-9',
      title: 'Case Management',
      iconId: 'cases',
      colorId: 'cases',
      railGroup: 'primary',
    });

    queue('workspace_pages:update', {
      data: pageRow({
        id: 'page-9',
        icon_id: 'housing',
        color_id: 'grants',
        rail_group: 'more',
      }),
      error: null,
    });
    const updated = await workspacePageApi.updateAppearance('page-9', {
      iconId: 'housing',
      colorId: 'grants',
      railGroup: 'more',
    });
    expect(updated.data).toMatchObject({
      iconId: 'housing',
      colorId: 'grants',
      railGroup: 'more',
    });

    // Pre-migration 42703 fallback on list
    queue(
      'workspace_pages:select',
      { data: null, error: { code: '42703', message: 'column icon_id does not exist' } },
      { data: [pageRow({ id: 'page-legacy', title: 'Legacy Page' })], error: null },
    );
    const listed = await workspacePageApi.list('org-a', 'programs');
    expect(listed.data?.map((p) => p.title)).toEqual(['Legacy Page']);
  });
});
