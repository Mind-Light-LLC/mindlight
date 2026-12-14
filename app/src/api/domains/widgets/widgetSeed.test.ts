import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_TASKS } from '@lib/widgetStarterCatalog';
import { callsTo, installRow, queue, resetFake, templateRow } from './widgetTestClient';

vi.mock('../../client', async () => ({
  api: { supabase: (await import('./widgetTestClient')).fakeSupabase },
}));

import { widgetLayoutApi } from './widgetLayoutApi';
import { templateSchedule } from './widgetSeed';

const DONOR_STARTERS = STARTER_TASKS.filter((s) => s.descriptor.tab === 'donors');

beforeEach(resetFake);

describe('seedStarterSet', () => {
  it('refuses a seat without owner, founder, ED or admin, before any write', async () => {
    queue('nonprofit_admins:select', { data: [{ role: 'member' }], error: null });
    queue('nonprofit_team:select', {
      data: [{ role: 'volunteer', operator_role: null }],
      error: null,
    });
    const res = await widgetLayoutApi.seedStarterSet('org-a', 'donors');
    expect(res.error?.code).toBe('forbidden');
    expect(callsTo('task_templates', 'insert')).toEqual([]);
    expect(callsTo('task_installs', 'insert')).toEqual([]);
  });

  it('creates missing starter templates and installs each at Suggest, skipping live ones', async () => {
    expect(DONOR_STARTERS.length).toBeGreaterThan(1);
    const [first, ...rest] = DONOR_STARTERS;
    queue('nonprofit_team:select', {
      data: [{ role: 'executive_director', operator_role: null }],
      error: null,
    });
    queue('task_templates:select', {
      data: [templateRow({ id: 'tpl-existing', name: first.descriptor.title, current_version: 2 })],
      error: null,
    });
    queue('task_installs:select', { data: [{ template_id: 'tpl-existing' }], error: null });
    rest.forEach((s, i) => {
      queue('task_templates:insert', {
        data: templateRow({ id: `tpl-${i}`, name: s.descriptor.title }),
        error: null,
      });
      queue('task_template_versions:insert', { data: null, error: null });
      queue('task_templates:update', { data: { id: `tpl-${i}` }, error: null });
      queue('task_installs:select', { data: [{ position: i }], error: null });
      queue('task_installs:insert', {
        data: installRow({ id: `inst-${i}`, template_id: `tpl-${i}` }),
        error: null,
      });
    });

    const res = await widgetLayoutApi.seedStarterSet('org-a', 'donors');
    expect(res.error).toBeNull();
    expect(res.data).toMatchObject({ templatesCreated: rest.length, alreadyInstalled: 1 });
    expect(res.data?.installed).toHaveLength(rest.length);

    const installs = callsTo('task_installs', 'insert').map((c) => c.payload);
    expect(installs.every((p) => p?.level === 'suggest' && p.tab === 'donors')).toBe(true);
    expect(installs.map((p) => p?.schedule)).toEqual(
      rest.map((s) => ('schedule' in s.descriptor.trigger ? s.descriptor.trigger.schedule : null)),
    );
    expect(callsTo('task_templates', 'update')[0].payload).toEqual({
      descriptor: rest[0].descriptor,
    });
  });
});

describe('templateSchedule', () => {
  it('maps a trigger to the bank schedule and keeps the cron for the install', () => {
    const at = (cron: string) => templateSchedule({ schedule: cron }).schedule;
    expect(templateSchedule({ event: 'gift.received' })).toEqual({
      schedule: 'on_event',
      scheduleEvent: 'gift.received',
      cron: null,
    });
    expect([at('0 7 * * 1-5'), at('0 8 * * 1'), at('0 8 1 * *')]).toEqual([
      'daily',
      'weekly',
      'monthly',
    ]);
    expect(templateSchedule({ schedule: '0 8 1 * *' }).cron).toBe('0 8 1 * *');
  });
});
