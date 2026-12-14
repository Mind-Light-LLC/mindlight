import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callsTo, fake, filterValue, queue, resetFake } from './widgetTestClient';

vi.mock('../../client', async () => ({
  api: { supabase: (await import('./widgetTestClient')).fakeSupabase },
}));

import { workspaceWorkflowPlacementApi } from './workspaceWorkflowPlacementApi';

const placementRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'placement-1',
  nonprofit_id: 'org-a',
  workspace_tab: 'programs',
  page_id: null,
  workflow_key: 'directory',
  position: 0,
  pinned: false,
  col_span: null,
  row_span: null,
  created_by: 'user-1',
  deleted_at: null,
  created_at: '2026-11-06T18:00:00Z',
  updated_at: '2026-11-06T18:00:00Z',
  ...overrides,
});

beforeEach(resetFake);

describe('workspaceWorkflowPlacementApi', () => {
  it('lists only live placements on one org, workspace and page', async () => {
    queue('workspace_workflow_placements:select', {
      data: [placementRow({ page_id: 'page-1' })],
      error: null,
    });
    const result = await workspaceWorkflowPlacementApi.list('org-a', 'programs', 'page-1');
    expect(result.data?.map((placement) => placement.key)).toEqual(['directory']);
    const call = callsTo('workspace_workflow_placements', 'select')[0];
    expect(filterValue(call, 'eq', 'nonprofit_id')).toBe('org-a');
    expect(filterValue(call, 'eq', 'workspace_tab')).toBe('programs');
    expect(filterValue(call, 'eq', 'page_id')).toBe('page-1');
    expect(filterValue(call, 'is', 'deleted_at')).toBeNull();
  });

  it('keeps an Overview workflow for the signed-in teammate', async () => {
    queue('workspace_workflow_placements:select', { data: [], error: null });
    queue('workspace_workflow_placements:insert', { data: placementRow(), error: null });
    const result = await workspaceWorkflowPlacementApi.keep('org-a', 'programs', null, 'directory');
    expect(result.data?.id).toBe('placement-1');
    expect(callsTo('workspace_workflow_placements', 'insert')[0].payload).toEqual({
      nonprofit_id: 'org-a',
      workspace_tab: 'programs',
      page_id: null,
      workflow_key: 'directory',
      created_by: 'user-1',
    });
    expect(
      filterValue(callsTo('workspace_workflow_placements', 'select')[0], 'is', 'page_id'),
    ).toBeNull();
  });

  it('treats a second Keep and a unique-index race as the same placement', async () => {
    queue('workspace_workflow_placements:select', {
      data: [placementRow()],
      error: null,
    });
    expect(
      (await workspaceWorkflowPlacementApi.keep('org-a', 'programs', null, 'directory')).data?.id,
    ).toBe('placement-1');
    expect(callsTo('workspace_workflow_placements', 'insert')).toHaveLength(0);

    resetFake();
    queue(
      'workspace_workflow_placements:select',
      { data: [], error: null },
      { data: [placementRow()], error: null },
    );
    queue('workspace_workflow_placements:insert', {
      data: null,
      error: { message: 'duplicate key', code: '23505' },
    });
    expect(
      (await workspaceWorkflowPlacementApi.keep('org-a', 'programs', null, 'directory')).data?.id,
    ).toBe('placement-1');
  });

  it('rejects invalid scope, workflow and signed-out writes before touching the DB', async () => {
    expect((await workspaceWorkflowPlacementApi.list('', 'programs', null)).error?.code).toBe(
      'invalid_input',
    );
    expect(
      (await workspaceWorkflowPlacementApi.keep('org-a', 'programs', null, 'admin-settings')).error
        ?.code,
    ).toBe('invalid_input');
    expect(
      (await workspaceWorkflowPlacementApi.keep('org-a', 'home', null, 'directory')).error?.code,
    ).toBe('invalid_input');
    // Home has no saved pages, so a Home card can never sit on one.
    expect(
      (await workspaceWorkflowPlacementApi.keep('org-a', 'home', 'page-1', 'waiting')).error?.code,
    ).toBe('invalid_input');
    expect(fake.calls).toEqual([]);
    fake.userId = null;
    expect(
      (await workspaceWorkflowPlacementApi.keep('org-a', 'programs', null, 'directory')).error
        ?.code,
    ).toBe('signed_out');
    expect(fake.calls).toEqual([]);
  });

  it('removes only one live placement within the requested scope', async () => {
    queue('workspace_workflow_placements:update', {
      data: placementRow({ deleted_at: '2026-11-06T18:05:00Z' }),
      error: null,
    });
    const result = await workspaceWorkflowPlacementApi.remove(
      'org-a',
      'programs',
      null,
      'placement-1',
    );
    expect(result.data?.deletedAt).toBe('2026-11-06T18:05:00Z');
    const call = callsTo('workspace_workflow_placements', 'update')[0];
    expect(Object.keys(call.payload ?? {})).toEqual(['deleted_at']);
    expect(filterValue(call, 'eq', 'id')).toBe('placement-1');
    expect(filterValue(call, 'eq', 'nonprofit_id')).toBe('org-a');
    expect(filterValue(call, 'eq', 'workspace_tab')).toBe('programs');
    expect(filterValue(call, 'is', 'page_id')).toBeNull();
    expect(filterValue(call, 'is', 'deleted_at')).toBeNull();
  });

  it('reports an RLS-filtered removal as forbidden', async () => {
    queue('workspace_workflow_placements:update', { data: null, error: null });
    const result = await workspaceWorkflowPlacementApi.remove(
      'org-a',
      'programs',
      null,
      'placement-1',
    );
    expect(result.error?.code).toBe('forbidden');
  });

  it('pins and moves using only layout columns', async () => {
    queue(
      'workspace_workflow_placements:update',
      { data: placementRow({ pinned: true }), error: null },
      { data: placementRow({ position: 4 }), error: null },
    );
    expect(
      (await workspaceWorkflowPlacementApi.pin('org-a', 'programs', null, 'placement-1', true)).data
        ?.pinned,
    ).toBe(true);
    expect(
      (await workspaceWorkflowPlacementApi.move('org-a', 'programs', null, 'placement-1', 4)).data
        ?.position,
    ).toBe(4);
    expect(
      callsTo('workspace_workflow_placements', 'update').map((call) =>
        Object.keys(call.payload ?? {}),
      ),
    ).toEqual([['pinned'], ['position']]);
  });

  it('resizes a card using only the two span columns', async () => {
    const resize = (colSpan: number | null, rowSpan: number | null) => {
      const size = { colSpan, rowSpan };
      return workspaceWorkflowPlacementApi.resize('org-a', 'programs', null, 'placement-1', size);
    };
    // Off the grid: refused before anything is sent.
    const refused = [
      await resize(5, 1),
      await resize(1, 4),
      await resize(0, 1),
      await resize(1.5, 1),
    ];
    expect(refused.map((result) => result.error?.code)).toEqual(Array(4).fill('invalid_input'));
    expect(fake.calls).toEqual([]);

    queue(
      'workspace_workflow_placements:update',
      { data: placementRow({ col_span: 2, row_span: 1 }), error: null },
      { data: placementRow(), error: null },
    );
    expect((await resize(2, 1)).data).toMatchObject({ colSpan: 2, rowSpan: 1 });
    // Null puts the card back to its default size.
    expect((await resize(null, null)).data).toMatchObject({ colSpan: null, rowSpan: null });
    expect(callsTo('workspace_workflow_placements', 'update').map((call) => call.payload)).toEqual([
      { col_span: 2, row_span: 1 },
      { col_span: null, row_span: null },
    ]);
  });

  it('ignores a card this build does not know instead of failing the page', async () => {
    queue('workspace_workflow_placements:select', {
      data: [
        placementRow(),
        placementRow({ id: 'placement-2', workflow_key: 'a-card-from-a-newer-build' }),
      ],
      error: null,
    });
    const result = await workspaceWorkflowPlacementApi.list('org-a', 'programs', null);
    expect(result.error).toBeNull();
    expect(result.data?.map((placement) => placement.key)).toEqual(['directory']);
  });

  it('reports database errors and malformed rows instead of hiding them', async () => {
    queue('workspace_workflow_placements:select', {
      data: [placementRow({ workspace_tab: 'financials' })],
      error: null,
    });
    expect((await workspaceWorkflowPlacementApi.list('org-a', 'programs', null)).error?.code).toBe(
      'unexpected_shape',
    );
    queue('workspace_workflow_placements:select', {
      data: null,
      error: { message: 'read denied', code: '42501' },
    });
    expect((await workspaceWorkflowPlacementApi.list('org-a', 'programs', null)).error?.code).toBe(
      'forbidden',
    );
  });
});
