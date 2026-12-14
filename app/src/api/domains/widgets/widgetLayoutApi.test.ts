import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callsTo,
  fake,
  filterValue,
  installRow,
  queue,
  resetFake,
  templateRow as baseTemplate,
} from './widgetTestClient';

const templateRow = () => baseTemplate({ current_version: 3 });

vi.mock('../../client', async () => ({
  api: { supabase: (await import('./widgetTestClient')).fakeSupabase },
}));

import { widgetLayoutApi } from './widgetLayoutApi';

const refused = { data: null, error: { message: 'rls', code: '42501' } };

beforeEach(resetFake);

describe('listForTab', () => {
  it('returns live installs on the tab, minus the ones I hid', async () => {
    const rows = [installRow(), installRow({ id: 'inst-2', position: 1 })];
    queue('task_installs:select', { data: rows, error: null });
    queue('task_install_hidden:select', { data: [{ install_id: 'inst-2' }], error: null });
    const res = await widgetLayoutApi.listForTab('org-a', 'donors');
    expect(res.error).toBeNull();
    expect(res.data?.map((w) => w.id)).toEqual(['inst-1']);
    expect(res.data?.[0]).toMatchObject({ name: 'Thank donors within 48 hours', kind: 'task' });
    const [read] = callsTo('task_installs', 'select');
    expect(filterValue(read, 'eq', 'tab')).toBe('donors');
    expect(filterValue(read, 'is', 'page_id')).toBeNull();
    expect(filterValue(read, 'is', 'retired_at')).toBeNull();
    expect(filterValue(callsTo('task_install_hidden', 'select')[0], 'eq', 'user_id')).toBe(
      'user-1',
    );
    expect(filterValue(callsTo('task_install_hidden', 'select')[0], 'in', 'install_id')).toEqual([
      'inst-1',
      'inst-2',
    ]);
  });

  it('lists only widgets on the selected saved page', async () => {
    queue('task_installs:select', { data: [installRow({ page_id: 'page-1' })], error: null });
    queue('task_install_hidden:select', { data: [], error: null });
    const result = await widgetLayoutApi.listForPage('org-a', 'donors', 'page-1');
    expect(result.data?.[0]?.pageId).toBe('page-1');
    expect(filterValue(callsTo('task_installs', 'select')[0], 'eq', 'page_id')).toBe('page-1');
  });

  it('refuses an unknown tab and a malformed row', async () => {
    const bad = await widgetLayoutApi.listForTab('org-a', 'nope' as 'donors');
    expect(bad.error?.code).toBe('invalid_input');
    expect(fake.calls).toEqual([]);
    queue('task_installs:select', { data: [installRow({ level: 'max' })], error: null });
    expect((await widgetLayoutApi.listForTab('org-a', 'donors')).error?.code).toBe(
      'unexpected_shape',
    );
  });
});

describe('install', () => {
  it('pins the current version at Suggest, as me, after the last position', async () => {
    queue('task_templates:select', { data: templateRow(), error: null });
    queue('task_installs:select', { data: [{ position: 4 }], error: null });
    queue('task_installs:insert', { data: installRow({ id: 'inst-9', position: 5 }), error: null });
    const res = await widgetLayoutApi.install('org-a', 'tpl-2', 'donors');
    expect(res.data?.id).toBe('inst-9');
    expect(callsTo('task_installs', 'insert')[0].payload).toMatchObject({
      template_id: 'tpl-2',
      pinned_version: 3,
      level: 'suggest',
      tab: 'donors',
      page_id: null,
      position: 5,
      installed_by: 'user-1',
      added_by: 'user-1',
    });
  });

  it('adds a widget to a saved page and calculates position there', async () => {
    queue('task_templates:select', { data: templateRow(), error: null });
    queue('task_installs:select', { data: [{ position: 2 }], error: null });
    queue('task_installs:insert', {
      data: installRow({ id: 'inst-page', page_id: 'page-1', position: 3 }),
      error: null,
    });
    const res = await widgetLayoutApi.installOnPage('org-a', 'tpl-2', 'donors', 'page-1');
    expect(res.data?.pageId).toBe('page-1');
    expect(filterValue(callsTo('task_installs', 'select')[0], 'eq', 'page_id')).toBe('page-1');
    expect(callsTo('task_installs', 'insert')[0].payload).toMatchObject({
      page_id: 'page-1',
      position: 3,
    });
  });

  it('refuses an unknown level before any call, and maps an RLS refusal to forbidden', async () => {
    const bad = await widgetLayoutApi.install('org-a', 'tpl-2', 'donors', 'max' as 'auto');
    expect(bad.error?.code).toBe('invalid_input');
    expect(fake.calls).toEqual([]);
    queue('task_templates:select', { data: templateRow(), error: null });
    queue('task_installs:insert', refused);
    const auto = await widgetLayoutApi.install('org-a', 'tpl-2', 'donors', 'auto');
    expect(auto.error?.code).toBe('forbidden');
  });
});

describe('updates', () => {
  it('reports an update RLS filtered out as forbidden, never success', async () => {
    queue('task_installs:update', { data: null, error: null });
    const res = await widgetLayoutApi.setLevel('inst-1', 'auto');
    expect(res.error?.code).toBe('forbidden');
    expect(callsTo('task_installs', 'update')[0].payload).toEqual({ level: 'auto' });
  });

  it('keeps, moves and retires', async () => {
    queue('task_installs:update', { data: installRow({ kept: true }), error: null });
    expect((await widgetLayoutApi.keep('inst-1')).data?.kept).toBe(true);
    expect((await widgetLayoutApi.move('inst-1', 1000)).error?.code).toBe('invalid_input');
    queue('task_installs:update', {
      data: installRow({ page_id: 'page-2', position: 3 }),
      error: null,
    });
    const moved = await widgetLayoutApi.moveToPage('inst-1', 'page-2', 3);
    expect(moved.data?.pageId).toBe('page-2');
    expect(callsTo('task_installs', 'update')[1].payload).toEqual({
      page_id: 'page-2',
      position: 3,
    });
    queue('task_installs:update', { data: installRow(), error: null });
    await widgetLayoutApi.remove('inst-1');
    const retire = callsTo('task_installs', 'update')[2];
    expect(typeof retire.payload?.retired_at).toBe('string');
    expect(filterValue(retire, 'eq', 'id')).toBe('inst-1');
  });
});

describe('replace', () => {
  it('places the new widget in the old slot and retires the old one with replaced_by', async () => {
    queue('task_installs:select', {
      data: installRow({ position: 2, level: 'auto', page_id: 'page-1' }),
      error: null,
    });
    queue('task_templates:select', { data: templateRow(), error: null });
    queue('task_installs:insert', {
      data: installRow({ id: 'inst-new', template_id: 'tpl-2', page_id: 'page-1' }),
      error: null,
    });
    queue('task_installs:update', { data: installRow(), error: null });
    const res = await widgetLayoutApi.replace('inst-1', 'tpl-2');
    expect(res.data?.id).toBe('inst-new');
    expect(callsTo('task_installs', 'insert')[0].payload).toMatchObject({
      position: 2,
      level: 'approve',
      page_id: 'page-1',
    });
    expect(callsTo('task_installs', 'update')[0].payload).toMatchObject({
      replaced_by: 'inst-new',
    });
  });

  it('retires the new widget again when the old one may not be replaced', async () => {
    queue('task_installs:select', { data: installRow({ added_by: 'someone-else' }), error: null });
    queue('task_templates:select', { data: templateRow(), error: null });
    queue('task_installs:insert', { data: installRow({ id: 'inst-new' }), error: null });
    queue('task_installs:update', { data: null, error: null }, { data: installRow(), error: null });
    const res = await widgetLayoutApi.replace('inst-1', 'tpl-2');
    expect(res.error?.code).toBe('forbidden');
    const rollback = callsTo('task_installs', 'update')[1];
    expect(filterValue(rollback, 'eq', 'id')).toBe('inst-new');
  });
});

describe('hide for me', () => {
  it('writes my own row, treats a second hide as done, and unhides only mine', async () => {
    queue(
      'task_installs:select',
      { data: installRow(), error: null },
      { data: installRow(), error: null },
    );
    queue(
      'task_install_hidden:insert',
      { data: null, error: null },
      {
        data: null,
        error: { message: 'duplicate key', code: '23505' },
      },
    );
    expect((await widgetLayoutApi.hideForMe('inst-1')).data).toBe(true);
    expect((await widgetLayoutApi.hideForMe('inst-1')).data).toBe(true);
    expect(callsTo('task_install_hidden', 'insert')[0].payload).toEqual({
      install_id: 'inst-1',
      nonprofit_id: 'org-a',
      user_id: 'user-1',
    });
    await widgetLayoutApi.unhide('inst-1');
    expect(filterValue(callsTo('task_install_hidden', 'delete')[0], 'eq', 'user_id')).toBe(
      'user-1',
    );
  });
});
