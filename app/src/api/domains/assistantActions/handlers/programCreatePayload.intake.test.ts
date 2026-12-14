import { describe, expect, it, vi } from 'vitest';
import { resolveProgramUpsertPayload } from './programCreatePayload';

vi.mock('../../../client', () => ({
  api: {
    query: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
}));

const SURFACE = {
  surfaceVersion: 1,
  modules: [
    {
      id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      type: 'inventory_catalog',
      title: 'Inventory',
      layout: 'half',
      config: {},
      visibility: 'staff',
    },
  ],
};

describe('resolveProgramUpsertPayload staged intake (row-shaped payload)', () => {
  it('honors top-level fields the nested basics path used to drop', async () => {
    const out = await resolveProgramUpsertPayload(
      {
        name: 'Weekend Backpack Meals',
        description: 'Weekend meal backpacks for kids.',
        category: 'food',
        location: 'Pasadena, CA',
        frequency: 'weekly',
        start_date: '2026-09-05',
        budget: 8400,
        status: 'planning',
        kpis: { targets: [{ metric: 'Weekend bags', target: '4200' }] },
      },
      'np-1',
    );
    expect(out.ok).toBe(true);
    if (out.ok !== true) return;
    expect(out.data.category).toBe('food');
    expect(out.data.location).toBe('Pasadena, CA');
    expect(out.data.frequency).toBe('weekly');
    expect(out.data.start_date).toBe('2026-09-05');
    expect(out.data.budget).toBe(8400);
    expect(out.data.kpis).toEqual({ targets: [{ metric: 'Weekend bags', target: '4200' }] });
  });

  it('nested basics still win over top-level fallbacks (existing callers unchanged)', async () => {
    const out = await resolveProgramUpsertPayload(
      {
        name: 'X',
        category: 'food',
        programDetails: { basics: { category: 'youth' } },
      },
      'np-1',
    );
    expect(out.ok).toBe(true);
    if (out.ok !== true) return;
    expect(out.data.category).toBe('youth');
  });

  it('carries a valid program_surface_v1 through the parser into workspace_config', async () => {
    const out = await resolveProgramUpsertPayload(
      {
        name: 'Weekend Backpack Meals',
        workspace_config: {
          program_surface_v1: SURFACE,
          categories: ['food', 7, ''],
          icon: 'backpack',
          creation_context: { source: 'phil_intake' },
        },
      },
      'np-1',
    );
    expect(out.ok).toBe(true);
    if (out.ok !== true) return;
    const cfg = out.data.workspace_config as Record<string, unknown>;
    const surface = cfg.program_surface_v1 as { modules: Array<{ type: string }> };
    expect(surface.modules).toHaveLength(1);
    expect(surface.modules[0].type).toBe('inventory_catalog');
    expect(cfg.categories).toEqual(['food']);
    expect(cfg.icon).toBe('backpack');
    expect(cfg.creation_context).toEqual({ source: 'phil_intake' });
  });

  it('drops an unknown module type rather than persisting it', async () => {
    const out = await resolveProgramUpsertPayload(
      {
        name: 'X',
        workspace_config: {
          program_surface_v1: {
            surfaceVersion: 1,
            modules: [
              { ...SURFACE.modules[0] },
              {
                ...SURFACE.modules[0],
                id: 'ffffffff-0000-1111-2222-333333333333',
                type: 'evil_iframe',
              },
            ],
          },
        },
      },
      'np-1',
    );
    expect(out.ok).toBe(true);
    if (out.ok !== true) return;
    const cfg = out.data.workspace_config as Record<string, unknown>;
    const surface = cfg.program_surface_v1 as { modules: Array<{ type: string }> };
    expect(surface.modules.map((m) => m.type)).toEqual(['inventory_catalog']);
  });

  it('a payload with no spec, lineage, or intake extras still produces a null workspace_config', async () => {
    const out = await resolveProgramUpsertPayload({ name: 'Plain' }, 'np-1');
    expect(out.ok).toBe(true);
    if (out.ok !== true) return;
    expect(out.data.workspace_config).toBeNull();
    expect(out.data.kpis).toBeNull();
  });
});
