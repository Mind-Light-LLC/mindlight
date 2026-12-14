import { describe, expect, it } from 'vitest';
import type { ProgramsPageData } from '../../data/programsPageData';
import {
  buildSenderResolver,
  buildShiftPeople,
  computeSharedPantryStats,
  getRoomHeadline,
  inferProgramRoomKind,
  readScaleSheetTotals,
} from './programOperatingRoomModel';

describe('programOperatingRoomModel', () => {
  it('classifies program room kinds and builds room headlines', () => {
    expect(inferProgramRoomKind('Food Distribution')).toBe('distribution');
    expect(inferProgramRoomKind('Food Recovery')).toBe('recovery');
    expect(inferProgramRoomKind('Mobile Pantry')).toBe('mobile');
    expect(inferProgramRoomKind('Food-Waste Education')).toBe('education');

    expect(getRoomHeadline('distribution', 'Food Distribution', 'Janelle').usesSharedPantry).toBe(
      true,
    );
    expect(getRoomHeadline('recovery', 'Food Recovery', null).title).toBe("Today's pickups");
    expect(getRoomHeadline('mobile', 'Mobile Pantry', null).title).toBe('This run');
    expect(getRoomHeadline('education', 'Food-Waste Education', 'Janelle').usesSharedPantry).toBe(
      false,
    );
  });

  it('resolves sender phones, shift pills, pantry stats, and scale sheet totals', () => {
    const channels = [
      {
        id: 'ch-1',
        nonprofit_id: 'org-1',
        program_id: 'p1',
        module_id: 'm1',
        module_type: 'inventory_catalog',
        phone_e164: '+14155550199',
        worker_name: 'Alex Chen',
        worker_role: 'volunteer',
        channel: 'sms',
        active: true,
        deleted_at: null,
        created_at: '',
        updated_at: '',
      },
    ];
    const data = {
      roster: [
        {
          id: 'tm-1',
          role: 'staff',
          phone: '+15105550101',
          profiles: { full_name: 'Janelle Morimoto' },
        },
      ],
    } as unknown as ProgramsPageData;

    const resolve = buildSenderResolver(channels, data.roster);
    expect(resolve('5105550101')).toEqual({ name: 'Janelle Morimoto', role: 'Staff' });
    expect(resolve('4155550199')).toEqual({ name: 'Alex Chen', role: 'Volunteer' });
    expect(resolve('')).toBeNull();

    const pills = buildShiftPeople(
      {
        id: 'p1',
        name: 'Food Distribution',
        lead_team_member_id: 'tm-1',
        assigned_staff: ['tm-1'],
      },
      data,
      channels,
    );
    expect(pills.map((p) => p.name)).toEqual(['Janelle Morimoto', 'Alex Chen']);

    const stats = computeSharedPantryStats([
      {
        id: 'r1',
        nonprofit_id: 'org-1',
        program_id: 'p1',
        module_id: 'm1',
        module_type: 'inventory_catalog',
        sort_order: 0,
        created_by: 'u1',
        created_at: '',
        updated_at: '',
        data: { name: 'eggs', quantity: 2, unit: 'dozen', direction: 'inbound' },
      },
      {
        id: 'r2',
        nonprofit_id: 'org-1',
        program_id: 'p1',
        module_id: 'm1',
        module_type: 'inventory_catalog',
        sort_order: 0,
        created_by: 'u1',
        created_at: '',
        updated_at: '',
        data: { name: 'greens', quantity: 10, unit: 'lb', direction: 'inbound', waste: true },
      },
    ]);
    expect(stats.totalOnHand).toBe(2);
    expect(stats.totalWaste).toBe(10);
    expect(stats.lowStock).toEqual([{ name: 'Eggs', quantity: 2, unit: 'dozen' }]);

    const scale = readScaleSheetTotals([
      {
        id: 's1',
        nonprofit_id: 'org-1',
        program_id: 'p2',
        module_id: 'm2',
        module_type: 'scale_sheet',
        sort_order: 0,
        created_by: 'u1',
        created_at: '2026-12-08T10:00:00Z',
        updated_at: '',
        data: { produce_lb: 100, dairy_lb: 20, other_lb: 30 },
      },
    ]);
    expect(scale.totalLb).toBe(150);
  });
});
