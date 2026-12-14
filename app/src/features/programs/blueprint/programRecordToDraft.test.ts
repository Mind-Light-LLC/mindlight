import { describe, expect, it } from 'vitest';
import { programRecordToDraft } from './programRecordToDraft';

describe('programRecordToDraft', () => {
  it('maps an existing program record with a passthrough bag', () => {
    const record = {
      id: 'prog-1',
      name: 'Community Food Pantry',
      description: 'Weekly grocery distribution',
      category: 'food',
      budget: 12500,
      frequency: 'Weekly',
      start_date: '2026-08-01',
      staff_count: 3,
      beneficiaries_served: 150,
      location: 'Downtown',
      status: 'active',
      color: 'linear-gradient(90deg, #10b981, #059669)',
      kpis: { targets: [{ metric: 'meals', target: '100' }] },
      assigned_staff: ['user-1'],
      campaign_id: 'camp-1',
      cover_image_url: 'https://mindlight.studio/cover.png',
      workspace_config: {
        program_spec_v1: { problem_statement: 'Hunger' },
        created_from_template: 'food-pantry',
        creation_context: {
          drivers: ['community_need'],
          blueprintId: 'food-pantry',
          source: 'blueprint_sheet',
        },
      },
    };

    const draft = programRecordToDraft(record);
    expect(draft.name).toBe('Community Food Pantry');
    expect(draft.category).toBe('food');
    expect(draft.budget).toBe(12500);
    expect(draft.staff_count).toBe(3);
    expect(draft.status).toBe('active');
    expect(draft.blueprintId).toBe('food-pantry');
    expect(draft.drivers).toEqual(['community_need']);

    const passthrough = draft.passthrough as Record<string, unknown>;
    expect(passthrough.assigned_staff).toEqual(['user-1']);
    expect(passthrough.campaign_id).toBe('camp-1');
    expect(passthrough.cover_image_url).toBe('https://mindlight.studio/cover.png');
    expect(passthrough.kpis).toEqual({ targets: [{ metric: 'meals', target: '100' }] });
    expect(passthrough.workspace_config).toEqual(record.workspace_config);
  });

  it('maps a partial Phil open_creation_flow seed tolerantly', () => {
    const seed = {
      name: 'Newcomer Resettlement',
      status: 'planning',
      color: 'linear-gradient(90deg, #06b6d4, #0891b2)',
      programSpec: {
        category: 'community',
        frequency: 'Year-Round',
        description: 'Arrival-to-stability casework',
        startDate: '2026-09-01',
      },
    };

    const draft = programRecordToDraft(seed);
    expect(draft.name).toBe('Newcomer Resettlement');
    expect(draft.category).toBe('community');
    expect(draft.frequency).toBe('Year-Round');
    expect(draft.description).toBe('Arrival-to-stability casework');
    expect(draft.start_date).toBe('2026-09-01');
    expect(draft.drivers).toEqual([]);
    // A seed carries no real columns, so there is nothing to round-trip.
    expect(draft.passthrough).toBeNull();
  });

  it('filters unknown drivers out of an existing creation_context', () => {
    const draft = programRecordToDraft({
      name: 'X',
      workspace_config: {
        creation_context: { drivers: ['seasonal', 'nonsense'], blueprintId: null },
      },
    });
    expect(draft.drivers).toEqual(['seasonal']);
  });
});
